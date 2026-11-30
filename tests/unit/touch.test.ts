// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../src/i18n/fr';
import { emptyRaw } from '../../src/input/keyboard';
import { TouchControls } from '../../src/input/touch';

let parent: HTMLElement;
const made: TouchControls[] = [];

function pointer(target: EventTarget, type: string, id: number, x = 0, y = 0): Event {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(e, { pointerId: id, clientX: x, clientY: y });
  target.dispatchEvent(e);
  return e;
}

function controls(onPause = vi.fn(), coarse = false): TouchControls {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: coarse && q.includes('coarse') }));
  const c = new TouchControls(parent, onPause);
  made.push(c);
  return c;
}

const btn = (c: TouchControls, k: string): HTMLButtonElement => c.root.querySelector<HTMLButtonElement>(`[data-k=${k}]`)!;
const zone = (c: TouchControls): HTMLElement => c.root.querySelector<HTMLElement>('.touch-stick-zone')!;

beforeEach(() => {
  document.body.innerHTML = '';
  parent = document.createElement('div');
  document.body.appendChild(parent);
  // happy-dom ne connaît pas la capture de pointeur.
  HTMLElement.prototype.setPointerCapture = vi.fn();
  vi.stubGlobal('navigator', { ...navigator, vibrate: vi.fn() });
});
afterEach(() => {
  // Les écouteurs de pointeur sont sur window : on relâche tout doigt resté posé.
  for (const c of made.splice(0)) c.root.remove();
  for (let id = 1; id <= 9; id++) pointer(window, 'pointerup', id);
  vi.unstubAllGlobals();
});

describe('TouchControls : construction', () => {
  it('pose le joystick, quatre boutons libellés et un bouton pause accessible', () => {
    const c = controls();
    expect(parent.contains(c.root)).toBe(true);
    expect(c.root.querySelectorAll('.tb')).toHaveLength(4);
    expect(btn(c, 'hook').textContent).toBe(t('touch.hook'));
    expect(btn(c, 'action').textContent).toBe(t('touch.action'));
    expect(btn(c, 'consume').textContent).toBe(t('touch.eat'));
    expect(btn(c, 'build').textContent).toBe(t('touch.build'));
    expect(c.root.querySelector('.tb-pause')!.getAttribute('aria-label')).toBe('Pause');
  });

  it('cachées sur un écran à souris, visibles dès le premier toucher', () => {
    const c = controls();
    expect(c.active).toBe(false);
    expect(c.root.classList.contains('visible')).toBe(false);
    window.dispatchEvent(new Event('touchstart'));
    expect(c.active).toBe(true);
    expect(c.root.classList.contains('visible')).toBe(true);
  });

  it('visibles d’emblée sur un écran tactile (pointeur grossier)', () => {
    expect(controls(vi.fn(), true).active).toBe(true);
  });

  it('setVisible masque et réaffiche le calque (menus, fin de partie)', () => {
    const c = controls();
    c.setVisible(false);
    expect(c.root.style.display).toBe('none');
    c.setVisible(true);
    expect(c.root.style.display).toBe('');
  });

  it('le bouton pause appelle le jeu', () => {
    const onPause = vi.fn();
    const c = controls(onPause);
    c.root.querySelector<HTMLButtonElement>('.tb-pause')!.click();
    expect(onPause).toHaveBeenCalledTimes(1);
  });
});

describe('TouchControls : joystick', () => {
  it('au repos, aucun déplacement et pas de visée tactile', () => {
    const r = controls().read();
    expect(r.move).toEqual({ x: 0, y: 0 });
    expect(r.aim).toBeNull();
    expect(r.action || r.hook || r.consume || r.build).toBe(false);
  });

  it('le joystick naît sous le doigt et donne une direction proportionnelle', () => {
    const c = controls();
    pointer(zone(c), 'pointerdown', 1, 100, 300);
    const base = c.root.querySelector<HTMLElement>('.touch-base')!;
    expect(base.style.left).toBe('100px');
    expect(base.style.top).toBe('300px');
    expect(base.classList.contains('on')).toBe(true);
    pointer(window, 'pointermove', 1, 126, 300);
    const r = c.read();
    expect(r.move.x).toBeCloseTo(0.5);
    expect(r.move.y).toBeCloseTo(0);
  });

  it('la course est plafonnée : un grand geste donne une direction de longueur 1', () => {
    const c = controls();
    pointer(zone(c), 'pointerdown', 1, 100, 100);
    pointer(window, 'pointermove', 1, 100 + 300, 100 + 400);
    const r = c.read();
    expect(Math.hypot(r.move.x, r.move.y)).toBeCloseTo(1);
    expect(r.move.x).toBeCloseTo(0.6);
    expect(r.move.y).toBeCloseTo(0.8);
    expect(c.root.querySelector<HTMLElement>('.touch-knob')!.style.transform).toContain('translate(');
  });

  it('un deuxième doigt (sur un bouton) ne détourne pas le joystick', () => {
    const c = controls();
    pointer(zone(c), 'pointerdown', 1, 100, 100);
    pointer(zone(c), 'pointerdown', 2, 500, 500); // ignoré : le joystick a déjà son doigt
    pointer(window, 'pointermove', 2, 900, 100);
    expect(c.read().move).toEqual({ x: 0, y: 0 });
    pointer(window, 'pointermove', 1, 100, 152);
    expect(c.read().move.y).toBeCloseTo(1);
    pointer(window, 'pointerup', 2);
    expect(c.read().move.y).toBeCloseTo(1);
  });

  it('lever le doigt (ou annulation système) recentre le joystick', () => {
    const c = controls();
    pointer(zone(c), 'pointerdown', 1, 0, 0);
    pointer(window, 'pointermove', 1, 52, 0);
    pointer(window, 'pointerup', 1);
    expect(c.read().move).toEqual({ x: 0, y: 0 });
    expect(c.root.querySelector<HTMLElement>('.touch-knob')!.style.transform).toBe('');
    pointer(zone(c), 'pointerdown', 3, 0, 0);
    pointer(window, 'pointermove', 3, 0, -52);
    expect(c.read().move.y).toBeCloseTo(-1);
    pointer(window, 'pointercancel', 3);
    expect(c.read().move.y).toBe(0);
  });
});

describe('TouchControls : boutons', () => {
  it('maintenu : le bouton reste appuyé d’une image à l’autre, avec retour visuel et vibration', () => {
    const c = controls();
    const b = btn(c, 'hook');
    const down = pointer(b, 'pointerdown', 4);
    expect(down.defaultPrevented).toBe(true);
    expect(b.classList.contains('on')).toBe(true);
    expect(navigator.vibrate).toHaveBeenCalledWith(8);
    expect(b.setPointerCapture).toHaveBeenCalledWith(4);
    expect(c.read().hook).toBe(true);
    c.endFrame();
    expect(c.read().hook).toBe(true);
    pointer(b, 'pointerup', 4);
    expect(b.classList.contains('on')).toBe(false);
    expect(c.read().hook).toBe(false);
  });

  it('un tapotement plus court qu’une image est quand même lu une fois', () => {
    const c = controls();
    const b = btn(c, 'build');
    pointer(b, 'pointerdown', 5);
    pointer(b, 'pointerup', 5);
    expect(c.read().build).toBe(true);
    expect(c.read().build).toBe(true); // tant que l'image n'est pas finie
    c.endFrame();
    expect(c.read().build).toBe(false);
  });

  it('chaque bouton alimente son propre champ, sans toucher aux autres', () => {
    const c = controls();
    for (const k of ['action', 'hook', 'consume', 'build'] as const) {
      pointer(btn(c, k), 'pointerdown', 6);
      const r = c.read();
      expect(r[k]).toBe(true);
      for (const o of ['action', 'hook', 'consume', 'build'] as const) if (o !== k) expect(r[o]).toBe(false);
      pointer(btn(c, k), 'pointerup', 6);
      c.endFrame();
    }
  });

  it('perte de capture ou annulation relâchent le bouton', () => {
    const c = controls();
    const b = btn(c, 'action');
    pointer(b, 'pointerdown', 7);
    c.endFrame();
    b.dispatchEvent(new Event('lostpointercapture'));
    expect(c.read().action).toBe(false);
    pointer(b, 'pointerdown', 7);
    c.endFrame();
    pointer(b, 'pointercancel', 7);
    expect(c.read().action).toBe(false);
  });

  it('read écrit dans l’objet fourni (aucune allocation par image) et efface une visée précédente', () => {
    const c = controls();
    const out = emptyRaw();
    out.aim = { x: 1, y: 0 };
    const move = out.move;
    expect(c.read(out)).toBe(out);
    expect(out.move).toBe(move);
    expect(out.aim).toBeNull();
  });
});
