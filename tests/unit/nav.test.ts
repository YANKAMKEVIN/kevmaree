// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MenuNav } from '../../src/ui/nav';

/** Fausse manette : `buttons` = indices appuyés, `axes` = 4 valeurs (modifiables entre deux lectures). */
interface FakePad {
  connected: boolean;
  axes: number[];
  buttons: { pressed: boolean; value: number }[];
}

function fakePad(): FakePad {
  return { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
}

let pads: (FakePad | null)[] = [];
const navs: MenuNav[] = [];

function key(code: string, repeat = false): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { code, repeat, cancelable: true, bubbles: true });
  window.dispatchEvent(e);
  return e;
}

/** Panneau de menu : trois boutons, un curseur (range) et un réglage à gauche/droite. */
function panel(html = ''): HTMLElement {
  const p = document.createElement('div');
  p.innerHTML =
    html ||
    `<button data-nav id="a">A</button>
     <button data-nav id="b">B</button>
     <button data-nav id="c">C</button>`;
  document.body.appendChild(p);
  return p;
}

function nav(p: HTMLElement | null, onBack: (() => void) | null = null): MenuNav {
  const n = new MenuNav();
  navs.push(n);
  n.attach(p, onBack);
  return n;
}

const focused = (): string => (document.activeElement as HTMLElement | null)?.id ?? '';
const nextFrame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));

beforeEach(() => {
  document.body.innerHTML = '';
  pads = [];
  vi.stubGlobal('navigator', { ...navigator, getGamepads: () => pads });
});
afterEach(() => {
  // Les écouteurs clavier restent sur window : on détache chaque menu pour qu'il ne réagisse plus.
  for (const n of navs.splice(0)) n.attach(null);
  vi.unstubAllGlobals();
});

describe('MenuNav au clavier', () => {
  it('donne le focus au premier élément à l’ouverture', async () => {
    const n = nav(panel());
    expect(n.active).toBe(true);
    await nextFrame();
    expect(focused()).toBe('a');
  });

  it('flèches et ZQSD parcourent la liste en boucle, et chaque déplacement fait un son', () => {
    const n = nav(panel());
    const moved = vi.fn();
    n.onMove = moved;
    document.getElementById('a')!.focus();
    expect(key('ArrowDown').defaultPrevented).toBe(true);
    expect(focused()).toBe('b');
    key('KeyS');
    expect(focused()).toBe('c');
    key('ArrowDown');
    expect(focused()).toBe('a');
    key('ArrowUp');
    expect(focused()).toBe('c');
    key('KeyW');
    expect(focused()).toBe('b');
    expect(moved).toHaveBeenCalledTimes(5);
  });

  it('sans élément sélectionné, bas mène au premier et haut au dernier', () => {
    nav(panel());
    (document.activeElement as HTMLElement | null)?.blur();
    key('ArrowUp');
    expect(focused()).toBe('c');
    (document.activeElement as HTMLElement).blur();
    key('ArrowDown');
    expect(focused()).toBe('a');
  });

  it('gauche/droite déplacent aussi le focus sur un bouton simple', () => {
    nav(panel());
    document.getElementById('b')!.focus();
    key('ArrowRight');
    expect(focused()).toBe('c');
    key('KeyA');
    expect(focused()).toBe('b');
    key('ArrowLeft');
    expect(focused()).toBe('a');
    key('KeyD');
    expect(focused()).toBe('b');
  });

  it('saute les éléments désactivés et ceux qui ne sont pas affichés', () => {
    const p = panel(`<button data-nav id="a">A</button><button data-nav id="b" disabled>B</button>
      <button data-nav id="c" class="cache">C</button><button data-nav id="d">D</button><button id="e">hors nav</button>`);
    // happy-dom ne calcule pas la mise en page : on simule l'élément masqué (offsetParent nul).
    Object.defineProperty(p.querySelector('.cache')!, 'offsetParent', { get: () => null });
    nav(p);
    document.getElementById('a')!.focus();
    key('ArrowDown');
    expect(focused()).toBe('d');
    key('ArrowDown');
    expect(focused()).toBe('a');
  });

  it('un élément « side » reçoit gauche/droite au lieu de déplacer le focus', () => {
    const p = panel(`<button data-nav id="a">A</button><button data-nav data-side="1" id="s">langue</button>`);
    nav(p);
    const got: number[] = [];
    const s = document.getElementById('s')!;
    s.addEventListener('side', (e) => got.push((e as CustomEvent<number>).detail));
    s.focus();
    expect(key('ArrowLeft').defaultPrevented).toBe(true);
    key('ArrowRight');
    expect(got).toEqual([-1, 1]);
    expect(focused()).toBe('s');
  });

  it('sur un curseur, le clavier laisse le navigateur régler la valeur (pas de double pas)', () => {
    const p = panel(`<input data-nav type="range" id="r" min="0" max="1" step="0.1" value="0.5">`);
    nav(p);
    const r = document.getElementById('r') as HTMLInputElement;
    r.focus();
    const e = key('ArrowRight');
    expect(e.defaultPrevented).toBe(false);
    expect(r.value).toBe('0.5');
  });

  it('Échap et P reviennent en arrière, une seule fois même si la touche est maintenue', () => {
    const back = vi.fn();
    nav(panel(), back);
    expect(key('Escape').defaultPrevented).toBe(true);
    key('Escape', true);
    key('Escape', true);
    key('KeyP');
    expect(back).toHaveBeenCalledTimes(2);
  });

  it('l’appui qui ferme le menu ne parvient pas au clavier du jeu (sinon la pause se rouvrait)', () => {
    nav(panel(), vi.fn());
    const game = vi.fn();
    window.addEventListener('keydown', game); // écouteur posé après le menu, comme celui du jeu
    key('Escape');
    key('ArrowDown');
    window.removeEventListener('keydown', game);
    expect(game).toHaveBeenCalledTimes(1);
    expect((game.mock.calls[0]![0] as KeyboardEvent).code).toBe('ArrowDown');
  });

  it('Échap sans retour prévu ne fait rien ; menu détaché : plus aucune réaction', () => {
    const n = nav(panel());
    document.getElementById('a')!.focus();
    expect(key('Escape').defaultPrevented).toBe(false);
    n.attach(null);
    expect(n.active).toBe(false);
    key('ArrowDown');
    expect(focused()).toBe('a');
  });

  it('un panneau vide ne plante pas', () => {
    nav(panel('<p>rien</p>'));
    expect(key('ArrowDown').defaultPrevented).toBe(false);
  });
});

describe('MenuNav à la manette', () => {
  function withPad(): FakePad {
    const p = fakePad();
    pads = [p];
    return p;
  }

  it('sans manette, ni menu : poll ne fait rien', () => {
    const n = nav(null);
    n.poll();
    nav(panel()).poll();
    expect(focused()).toBe('');
  });

  it('stick et croix déplacent le focus sur front montant seulement', () => {
    const pad = withPad();
    const n = nav(panel());
    document.getElementById('a')!.focus();
    n.poll(); // première lecture : rien n'est enfoncé
    pad.axes[1] = 0.9;
    n.poll();
    expect(focused()).toBe('b');
    n.poll(); // maintenu : pas de répétition
    expect(focused()).toBe('b');
    pad.axes[1] = 0;
    n.poll();
    pad.buttons[12]!.pressed = true; // croix haut
    n.poll();
    expect(focused()).toBe('a');
    pad.buttons[12]!.pressed = false;
    n.poll();
    pad.buttons[15]!.pressed = true; // croix droite
    n.poll();
    expect(focused()).toBe('b');
    pad.buttons[15]!.pressed = false;
    n.poll();
    pad.axes[0] = -1; // stick gauche
    n.poll();
    expect(focused()).toBe('a');
  });

  it('A valide l’élément sélectionné, B et Start reviennent en arrière', () => {
    const pad = withPad();
    const back = vi.fn();
    const n = nav(panel(), back);
    const clicked = vi.fn();
    const a = document.getElementById('a')!;
    a.addEventListener('click', clicked);
    a.focus();
    n.poll();
    pad.buttons[0]!.pressed = true;
    n.poll();
    n.poll();
    expect(clicked).toHaveBeenCalledTimes(1);
    pad.buttons[0]!.pressed = false;
    pad.buttons[1]!.pressed = true;
    n.poll();
    pad.buttons[1]!.pressed = false;
    n.poll();
    pad.buttons[9]!.pressed = true;
    n.poll();
    expect(back).toHaveBeenCalledTimes(2);
  });

  it('Start maintenu à l’ouverture de la pause ne la referme pas : il faut relâcher', () => {
    const pad = withPad();
    pad.buttons[9]!.pressed = true; // Start vient d'ouvrir la pause et est encore enfoncé
    const back = vi.fn();
    const n = nav(panel(), back);
    n.poll();
    n.poll();
    expect(back).not.toHaveBeenCalled();
    pad.buttons[9]!.pressed = false;
    n.poll();
    pad.buttons[9]!.pressed = true;
    n.poll();
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('un état périmé d’un menu précédent ne déclenche rien au menu suivant', () => {
    const pad = withPad();
    const n = nav(panel());
    n.poll();
    pad.axes[1] = 1;
    const back = vi.fn();
    n.attach(panel(), back); // le stick est encore poussé quand le nouveau menu s'ouvre
    document.querySelectorAll<HTMLElement>('#a')[1]!.focus();
    n.poll();
    expect(focused()).toBe('a');
  });

  it('à la manette, gauche/droite règlent un curseur d’un pas', () => {
    const pad = withPad();
    const p = panel(`<input data-nav type="range" id="r" min="0" max="1" step="0.25" value="0.5">`);
    const n = nav(p);
    const r = document.getElementById('r') as HTMLInputElement;
    const changed = vi.fn();
    r.addEventListener('input', changed);
    r.focus();
    n.poll();
    pad.axes[0] = 1;
    n.poll();
    expect(Number(r.value)).toBeCloseTo(0.75);
    pad.axes[0] = 0;
    n.poll();
    pad.axes[0] = -1;
    n.poll();
    expect(Number(r.value)).toBeCloseTo(0.5);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('une manette débranchée est ignorée', () => {
    const pad = withPad();
    pad.connected = false;
    pad.buttons[9]!.pressed = true;
    const back = vi.fn();
    const n = nav(panel(), back);
    n.poll();
    n.poll();
    expect(back).not.toHaveBeenCalled();
  });
});
