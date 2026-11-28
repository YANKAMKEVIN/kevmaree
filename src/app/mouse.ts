import type { InputManager } from '../input/manager';
import type { GameState } from '../sim/types';

/** Visée du grappin à la souris (solo) : clic maintenu = charge, la direction suit le curseur. */
export function attachMouseAim(
  canvas: HTMLCanvasElement,
  input: InputManager,
  toWorld: (sx: number, sy: number) => { x: number; y: number },
  getState: () => GameState | null,
): void {
  let mx = 0;
  let my = 0;
  const aim = () => {
    const s = getState();
    if (!s) return;
    const p = s.players[0];
    const w = toWorld(mx, my);
    const dx = w.x - p.pos.x;
    const dy = w.y - p.pos.y;
    const l = Math.hypot(dx, dy) || 1;
    input.mouse.dir = { x: dx / l, y: dy / l };
  };
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mx = e.offsetX;
    my = e.offsetY;
    if (input.mouse.held) aim();
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || input.coop) return;
    mx = e.offsetX;
    my = e.offsetY;
    input.mouse.held = true;
    aim();
  });
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse') return;
    input.mouse.held = false;
    input.mouse.dir = null;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
