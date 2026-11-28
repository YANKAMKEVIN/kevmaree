import { emptyRaw, type RawState } from './keyboard';

const DEAD = 0.22;

export type PadState = RawState & { pause: boolean };

export const emptyPad = (): PadState => ({ ...emptyRaw(), pause: false });

function axis(v: number): number {
  return Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD);
}

function pressed(pad: Gamepad, i: number): boolean {
  return !!pad.buttons[i]?.pressed;
}

/** Lit une manette dans `out` (réutilisé d'une image à l'autre). La visée réutilise son propre objet. */
export function readPad(pad: Gamepad, out: PadState = emptyPad(), aimSlot: { x: number; y: number } = { x: 0, y: 0 }): PadState {
  let x = axis(pad.axes[0] ?? 0);
  let y = axis(pad.axes[1] ?? 0);
  if (pressed(pad, 14)) x = -1;
  if (pressed(pad, 15)) x = 1;
  if (pressed(pad, 12)) y = -1;
  if (pressed(pad, 13)) y = 1;
  out.move.x = x;
  out.move.y = y;
  const ax = axis(pad.axes[2] ?? 0);
  const ay = axis(pad.axes[3] ?? 0);
  if (Math.hypot(ax, ay) > 0.3) {
    aimSlot.x = ax;
    aimSlot.y = ay;
    out.aim = aimSlot;
  } else out.aim = null;
  out.action = pressed(pad, 0);
  out.build = pressed(pad, 1) || pressed(pad, 5);
  out.hook = pressed(pad, 2) || pressed(pad, 7) || pressed(pad, 6);
  out.consume = pressed(pad, 3) || pressed(pad, 4);
  out.pause = pressed(pad, 9);
  return out;
}

/** Une touche ou un stick de la manette est-il sollicité ? */
export function padActive(pad: Gamepad): boolean {
  for (let i = 0; i < pad.buttons.length; i++) if (pad.buttons[i]!.pressed) return true;
  for (let i = 0; i < pad.axes.length; i++) if (Math.abs(pad.axes[i]!) > 0.5) return true;
  return false;
}

/** Manettes branchées, rangées dans `out` (vidé puis rempli : pas de nouveau tableau par image). */
export function connectedPads(out: Gamepad[] = []): Gamepad[] {
  out.length = 0;
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return out;
  const all = navigator.getGamepads();
  for (let i = 0; i < all.length; i++) {
    const p = all[i];
    if (p && p.connected) out.push(p);
  }
  return out;
}
