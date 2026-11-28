import type { Intent } from '../sim/intent';
import { clearRaw, emptyRaw, type RawState } from './keyboard';

/**
 * Fusionne plusieurs sources (clavier, manette, tactile, souris) : OU logique et vecteur dominant.
 * Les `count` premières entrées de `list` sont lues ; le résultat est écrit dans `out` (aucune allocation
 * quand l'appelant fournit `out`).
 */
export function mergeRaw(list: readonly RawState[], out: RawState = emptyRaw(), count = list.length, aimSlot?: { x: number; y: number }): RawState {
  const aim = aimSlot ?? out.aim;
  clearRaw(out);
  let best = 0;
  for (let i = 0; i < count; i++) {
    const r = list[i]!;
    const l = Math.hypot(r.move.x, r.move.y);
    if (l > best) {
      best = l;
      out.move.x = r.move.x;
      out.move.y = r.move.y;
    }
    if (r.aim) {
      const a = aim ?? { x: 0, y: 0 };
      a.x = r.aim.x;
      a.y = r.aim.y;
      out.aim = a;
    }
    out.action ||= r.action;
    out.hook ||= r.hook;
    out.consume ||= r.consume;
    out.build ||= r.build;
  }
  return out;
}

/** Détecte les fronts montants (appuis) entre deux lectures successives. */
export class EdgeTracker {
  private prev = { action: false, consume: false, build: false };
  /** Intention rendue, réutilisée d'une image à l'autre : elle n'est valable que jusqu'au prochain appel. */
  private readonly it: Intent = { move: { x: 0, y: 0 }, aim: null, hook: false, action: false, consume: false, build: false };
  private readonly aim = { x: 0, y: 0 };

  toIntent(cur: RawState): Intent {
    const it = this.it;
    it.move.x = cur.move.x;
    it.move.y = cur.move.y;
    if (cur.aim) {
      this.aim.x = cur.aim.x;
      this.aim.y = cur.aim.y;
      it.aim = this.aim;
    } else it.aim = null;
    it.hook = cur.hook;
    it.action = cur.action && !this.prev.action;
    it.consume = cur.consume && !this.prev.consume;
    it.build = cur.build && !this.prev.build;
    this.prev.action = cur.action;
    this.prev.consume = cur.consume;
    this.prev.build = cur.build;
    return it;
  }

  reset(): void {
    this.prev.action = this.prev.consume = this.prev.build = false;
  }
}
