import { emptyRaw, type RawState } from './keyboard';

const DEAD = 0.22;

function axis(v: number): number {
  return Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD);
}

export function readPad(pad: Gamepad): RawState & { pause: boolean } {
  const r = emptyRaw();
  const b = (i: number) => !!pad.buttons[i]?.pressed;
  let x = axis(pad.axes[0] ?? 0);
  let y = axis(pad.axes[1] ?? 0);
  if (b(14)) x = -1;
  if (b(15)) x = 1;
  if (b(12)) y = -1;
  if (b(13)) y = 1;
  r.move = { x, y };
  const ax = axis(pad.axes[2] ?? 0);
  const ay = axis(pad.axes[3] ?? 0);
  r.aim = Math.hypot(ax, ay) > 0.3 ? { x: ax, y: ay } : null;
  r.action = b(0);
  r.build = b(1) || b(5);
  r.hook = b(2) || b(7) || b(6);
  r.consume = b(3) || b(4);
  return { ...r, pause: b(9) };
}

export function connectedPads(): Gamepad[] {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
  return Array.from(navigator.getGamepads()).filter((p): p is Gamepad => !!p && p.connected);
}
