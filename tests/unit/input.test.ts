import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keyLabel, P1_KEYS, P2_KEYS, resetLayout, soloKeys } from '../../src/input/bindings';
import { connectedPads, padActive, readPad } from '../../src/input/gamepad';
import { emptyRaw, Keyboard, type RawState } from '../../src/input/keyboard';
import { InputManager } from '../../src/input/manager';
import { EdgeTracker, mergeRaw } from '../../src/input/merge';

/** Fausse manette : `buttons` = indices appuyés, `axes` = 4 valeurs. */
function pad(buttons: number[] = [], axes: number[] = [0, 0, 0, 0], connected = true): Gamepad {
  return {
    connected,
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: buttons.includes(i), touched: false, value: buttons.includes(i) ? 1 : 0 })),
  } as unknown as Gamepad;
}

let pads: (Gamepad | null)[] = [];
beforeEach(() => {
  pads = [];
  vi.stubGlobal('navigator', { getGamepads: () => pads });
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetLayout();
});

function key(target: EventTarget, type: 'keydown' | 'keyup', code: string, repeat = false): Event {
  const e = new Event(type, { cancelable: true });
  Object.assign(e, { code, repeat });
  target.dispatchEvent(e);
  return e;
}

function attached(): { kb: Keyboard; t: EventTarget; detach: () => void } {
  const kb = new Keyboard();
  const t = new EventTarget();
  const detach = kb.attach(t as unknown as Window);
  return { kb, t, detach };
}

describe('clavier', () => {
  it('lit les déplacements et normalise la diagonale', () => {
    const { kb, t } = attached();
    key(t, 'keydown', 'KeyD');
    key(t, 'keydown', 'KeyS');
    const r = kb.read(P1_KEYS);
    expect(r.move.x).toBeCloseTo(Math.SQRT1_2);
    expect(r.move.y).toBeCloseTo(Math.SQRT1_2);
  });

  it('un appui relâché avant la lecture compte quand même une fois', () => {
    const { kb, t } = attached();
    key(t, 'keydown', 'Space');
    key(t, 'keyup', 'Space');
    expect(kb.read(P1_KEYS).action).toBe(true);
    kb.endFrame();
    expect(kb.read(P1_KEYS).action).toBe(false);
  });

  it('ignore la répétition automatique et empêche le défilement de la page', () => {
    const { kb, t } = attached();
    const calls: string[] = [];
    kb.onPress((c) => calls.push(c));
    const e = key(t, 'keydown', 'Space');
    key(t, 'keydown', 'Space', true);
    expect(calls).toEqual(['Space']);
    expect(e.defaultPrevented).toBe(true);
    expect(key(t, 'keydown', 'KeyE').defaultPrevented).toBe(false);
  });

  it('perdre le focus relâche toutes les touches', () => {
    const { kb, t } = attached();
    key(t, 'keydown', 'KeyW');
    t.dispatchEvent(new Event('blur'));
    expect(kb.read(P1_KEYS).move.y).toBe(0);
  });

  it('détacher retire les écouteurs', () => {
    const { kb, t, detach } = attached();
    detach();
    key(t, 'keydown', 'KeyD');
    expect(kb.down.size).toBe(0);
  });

  it('read remplit l’objet fourni sans en créer un autre', () => {
    const { kb, t } = attached();
    const out = emptyRaw();
    const move = out.move;
    key(t, 'keydown', 'KeyA');
    expect(kb.read(P1_KEYS, out)).toBe(out);
    expect(out.move).toBe(move);
    expect(out.move.x).toBe(-1);
  });

  it('en solo, les deux jeux de touches pilotent Lio ; l’objet est construit une seule fois', () => {
    const k = soloKeys();
    expect(soloKeys()).toBe(k);
    expect(k.up).toEqual([...P1_KEYS.up, ...P2_KEYS.up]);
    expect(k.build).toContain('Slash');
  });

  it('libellés AZERTY par défaut', () => {
    expect(keyLabel('KeyW')).toBe('Z');
    expect(keyLabel('KeyQ')).toBe('A');
    expect(keyLabel('KeyZ')).toBe('Z');
  });
});

describe('manette', () => {
  it('zone morte : un stick à peine incliné ne bouge pas', () => {
    expect(readPad(pad([], [0.1, -0.15, 0, 0])).move).toEqual({ x: 0, y: 0 });
    expect(readPad(pad([], [1, 0, 0, 0])).move.x).toBeCloseTo(1);
  });

  it('la croix directionnelle l’emporte sur le stick', () => {
    const r = readPad(pad([14, 13], [0.9, -0.9, 0, 0]));
    expect(r.move).toEqual({ x: -1, y: 1 });
  });

  it('boutons : A action, B/RB construire, X/gâchettes grappin, Y/LB manger, Start pause', () => {
    expect(readPad(pad([0])).action).toBe(true);
    expect(readPad(pad([5])).build).toBe(true);
    expect(readPad(pad([7])).hook).toBe(true);
    expect(readPad(pad([4])).consume).toBe(true);
    expect(readPad(pad([9])).pause).toBe(true);
  });

  it('stick droit : visée seulement au-delà du seuil, dans l’objet de visée fourni', () => {
    const slot = { x: 0, y: 0 };
    const out = readPad(pad([], [0, 0, 0.9, 0]), undefined, slot);
    expect(out.aim).toBe(slot);
    expect(slot.x).toBeGreaterThan(0.8);
    expect(readPad(pad([], [0, 0, 0.3, 0])).aim).toBeNull();
  });

  it('connectedPads ignore les emplacements vides et réutilise le tableau fourni', () => {
    pads = [null, pad(), pad([], undefined, false)];
    const arr: Gamepad[] = [];
    expect(connectedPads(arr)).toBe(arr);
    expect(arr).toHaveLength(1);
    pads = [];
    expect(connectedPads(arr)).toHaveLength(0);
  });

  it('sans API Gamepad, aucune manette', () => {
    vi.stubGlobal('navigator', {});
    expect(connectedPads()).toEqual([]);
  });

  it('padActive repère un bouton ou un stick franchement incliné', () => {
    expect(padActive(pad())).toBe(false);
    expect(padActive(pad([3]))).toBe(true);
    expect(padActive(pad([], [0, 0.7, 0, 0]))).toBe(true);
  });
});

describe('fusion des sources et fronts montants', () => {
  const raw = (o: Partial<RawState>): RawState => ({ ...emptyRaw(), ...o });

  it('le vecteur le plus long gagne, les boutons se combinent en OU', () => {
    const m = mergeRaw([raw({ move: { x: 0.2, y: 0 }, action: true }), raw({ move: { x: 0, y: -0.9 }, build: true })]);
    expect(m.move).toEqual({ x: 0, y: -0.9 });
    expect(m.action && m.build).toBe(true);
  });

  it('ne lit que les `count` premières sources et écrit dans `out`', () => {
    const out = emptyRaw();
    const slot = { x: 0, y: 0 };
    mergeRaw([raw({ aim: { x: 1, y: 0 } }), raw({ action: true })], out, 1, slot);
    expect(out.action).toBe(false);
    expect(out.aim).toBe(slot);
    mergeRaw([], out, 0, slot);
    expect(out.aim).toBeNull();
  });

  it('un appui maintenu ne déclenche qu’une fois ; le grappin reste maintenu', () => {
    const e = new EdgeTracker();
    const held = raw({ action: true, hook: true });
    expect(e.toIntent(held).action).toBe(true);
    const second = e.toIntent(held);
    expect(second.action).toBe(false);
    expect(second.hook).toBe(true);
    expect(e.toIntent(raw({})).action).toBe(false);
    expect(e.toIntent(held).action).toBe(true);
    e.reset();
    expect(e.toIntent(held).action).toBe(true);
  });

  it('l’intention rendue est réutilisée mais garde sa propre copie du vecteur', () => {
    const e = new EdgeTracker();
    const r = raw({ move: { x: 1, y: 0 }, aim: { x: 0, y: 1 } });
    const a = e.toIntent(r);
    r.move.x = 0.5;
    r.aim!.y = -1;
    expect(a.move.x).toBe(1);
    expect(a.aim).toEqual({ x: 0, y: 1 });
    expect(e.toIntent(r)).toBe(a);
  });
});

describe('gestionnaire d’entrées', () => {
  function manager(coop: boolean): { m: InputManager; t: EventTarget } {
    const m = new InputManager();
    m.coop = coop;
    const t = new EventTarget();
    m.kb.attach(t as unknown as Window);
    return { m, t };
  }

  it('solo : Lio répond aux flèches comme à ZQSD, Maëlle (IA) ne reçoit rien', () => {
    const { m, t } = manager(false);
    key(t, 'keydown', 'ArrowLeft');
    key(t, 'keydown', 'KeyE');
    const [a, b] = m.intents();
    expect(a.move.x).toBe(-1);
    expect(a.hook).toBe(true);
    expect(b.move).toEqual({ x: 0, y: 0 });
    expect(b.hook).toBe(false);
  });

  it('coop : chaque joueur a son jeu de touches', () => {
    const { m, t } = manager(true);
    key(t, 'keydown', 'KeyD');
    key(t, 'keydown', 'ArrowUp');
    const [a, b] = m.intents();
    expect(a.move).toEqual({ x: 1, y: 0 });
    expect(b.move).toEqual({ x: 0, y: -1 });
  });

  it('coop avec une manette : elle va au joueur 2', () => {
    const { m } = manager(true);
    pads = [pad([0], [1, 0, 0, 0])];
    const [a, b] = m.intents();
    expect(a.action).toBe(false);
    expect(b.action).toBe(true);
    expect(b.move.x).toBeCloseTo(1);
    expect(m.lastDevice).toBe('pad');
  });

  it('coop avec deux manettes : une par joueur', () => {
    const { m } = manager(true);
    pads = [pad([4]), pad([1])];
    const [a, b] = m.intents();
    expect(a.consume).toBe(true);
    expect(a.build).toBe(false);
    expect(b.build).toBe(true);
  });

  it('solo : la souris maintenue vise et charge le grappin', () => {
    const { m } = manager(false);
    m.mouse.dir = { x: 0, y: -1 };
    m.mouse.held = true;
    const [a] = m.intents();
    expect(a.hook).toBe(true);
    expect(a.aim).toEqual({ x: 0, y: -1 });
    m.mouse.held = false;
    expect(m.intents()[0].aim).toBeNull();
  });

  it('solo : les commandes tactiles actives sont lues', () => {
    const { m } = manager(false);
    const endFrame = vi.fn();
    m.touch = {
      active: true,
      read: (r: RawState) => {
        r.move.x = 0;
        r.move.y = 1;
        r.consume = true;
        return r;
      },
      endFrame,
    } as never;
    const [a] = m.intents();
    expect(a.move.y).toBe(1);
    expect(a.consume).toBe(true);
    m.endFrame();
    expect(endFrame).toHaveBeenCalled();
  });

  it('dernier appareil utilisé : clavier, manette ou doigt, selon ce qui vient de bouger', () => {
    const { m, t } = manager(false);
    let touching = false;
    m.touch = {
      active: true,
      read: (r: RawState) => {
        r.move.x = touching ? 1 : 0;
        r.move.y = 0;
        r.action = r.hook = r.consume = r.build = false;
        return r;
      },
      endFrame: () => undefined,
    } as never;
    m.intents();
    expect(m.lastDevice).toBe('keyboard');
    touching = true;
    m.intents();
    expect(m.lastDevice).toBe('touch');
    touching = false;
    m.intents(); // rien ne bouge : l'appareil ne change pas
    expect(m.lastDevice).toBe('touch');
    pads = [pad([0])];
    m.intents();
    expect(m.lastDevice).toBe('pad');
    pads = [pad()];
    key(t, 'keydown', 'KeyR');
    m.intents();
    expect(m.lastDevice).toBe('keyboard');
    key(t, 'keyup', 'KeyR');
    m.coop = true;
    touching = true;
    m.intents();
    expect(m.lastDevice).toBe('touch');
    key(t, 'keydown', 'ArrowUp');
    m.intents();
    expect(m.lastDevice).toBe('keyboard');
  });

  it('absorbHeld : en sortant d’un menu, la touche qui l’a fermé ne déclenche rien en jeu', () => {
    const { m, t } = manager(false);
    key(t, 'keydown', 'Enter'); // Entrée vient de valider « Reprendre » (et c'est l'action du joueur 2)
    key(t, 'keydown', 'Escape');
    m.absorbHeld();
    expect(m.intents()[0].action).toBe(false);
    expect(m.pausePressed()).toBe(false);
    key(t, 'keyup', 'Enter');
    key(t, 'keyup', 'Escape');
    m.endFrame();
    m.intents();
    expect(m.pausePressed()).toBe(false);
    key(t, 'keydown', 'Enter');
    expect(m.intents()[0].action).toBe(true);
    key(t, 'keydown', 'Escape');
    expect(m.pausePressed()).toBe(true);
  });

  it('pause : un seul front par appui, au clavier comme à la manette', () => {
    const { m, t } = manager(false);
    key(t, 'keydown', 'Escape');
    expect(m.pausePressed()).toBe(true);
    expect(m.pausePressed()).toBe(false);
    key(t, 'keyup', 'Escape');
    m.endFrame();
    expect(m.pausePressed()).toBe(false);
    pads = [pad([9])];
    expect(m.pausePressed()).toBe(true);
    expect(m.pausePressed()).toBe(false);
  });

  it('aucune allocation par image : mêmes objets d’une image à l’autre', () => {
    const { m, t } = manager(false);
    pads = [pad([], [0, 0, 0.9, 0.2])];
    key(t, 'keydown', 'KeyD');
    const first = m.intents();
    const [a, b] = first;
    const move = a.move;
    const aim = a.aim;
    m.endFrame();
    pads = [pad([], [0, 0, -0.9, 0.2])];
    const second = m.intents();
    expect(second).toBe(first);
    expect(second[0]).toBe(a);
    expect(second[1]).toBe(b);
    expect(second[0].move).toBe(move);
    expect(second[0].aim).toBe(aim);
    expect(aim!.x).toBeLessThan(0);
  });

  it('reset oublie les appuis en cours (un appui maintenu redéclenche)', () => {
    const { m, t } = manager(false);
    key(t, 'keydown', 'Space');
    expect(m.intents()[0].action).toBe(true);
    expect(m.intents()[0].action).toBe(false);
    m.reset();
    expect(m.intents()[0].action).toBe(true);
  });
});
