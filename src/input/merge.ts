import type { Intent } from '../sim/intent';
import { emptyRaw, type RawState } from './keyboard';

/** Fusionne plusieurs sources (clavier, manette, tactile, souris) : OU logique et vecteur dominant. */
export function mergeRaw(list: RawState[]): RawState {
  const out = emptyRaw();
  let best = 0;
  for (const r of list) {
    const l = Math.hypot(r.move.x, r.move.y);
    if (l > best) {
      best = l;
      out.move = { ...r.move };
    }
    if (r.aim) out.aim = { ...r.aim };
    out.action ||= r.action;
    out.hook ||= r.hook;
    out.consume ||= r.consume;
    out.build ||= r.build;
  }
  return out;
}

/** Détecte les fronts montants (appuis) entre deux lectures successives. */
export class EdgeTracker {
  private prev = emptyRaw();

  toIntent(cur: RawState): Intent {
    const it: Intent = {
      move: cur.move,
      aim: cur.aim,
      hook: cur.hook,
      action: cur.action && !this.prev.action,
      consume: cur.consume && !this.prev.consume,
      build: cur.build && !this.prev.build,
    };
    this.prev = { ...cur, move: { ...cur.move } };
    return it;
  }

  reset(): void {
    this.prev = emptyRaw();
  }
}
