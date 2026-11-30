import { CFG } from '../config';
import { dist, lerp } from '../core/vec';
import { raftRadius } from '../sim/raft';
import type { GameState } from '../sim/types';

export interface View {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** La scène d'île reste affichée pendant la victoire (on y rallume le phare). */
export function onIsland(s: GameState): boolean {
  return !!s.scene && (s.mode === 'island' || s.mode === 'won' || s.mode === 'lost');
}

/**
 * Caméra qui suit les deux naufragés. Sans DOM, donc testable :
 * elle cadre le duo, se recadre net à chaque changement de scène et ne sort pas de l'île.
 * Les objets `target` et `view` sont réutilisés d'une image à l'autre (pas d'allocation par frame).
 */
export class Camera {
  x = 0;
  y = 0;
  zoom = 1;
  private lastMode = '';
  private readonly target = { x: 0, y: 0, zoom: 1 };
  private readonly v: View = { x0: 0, y0: 0, x1: 0, y1: 0 };

  /**
   * Point visé et zoom voulu pour un écran de w × h pixels CSS. `raftR` : rayon du radeau s'il est
   * déjà connu (index du rendu), sinon recalculé.
   */
  aim(s: GameState, w: number, h: number, raftR?: number): { x: number; y: number; zoom: number } {
    const [a, b] = s.players;
    const midX = (a.pos.x + b.pos.x) / 2;
    const midY = (a.pos.y + b.pos.y) / 2;
    const minDim = Math.min(w, h);
    const t = this.target;
    if (onIsland(s)) {
      const sc = s.scene!;
      const want = Math.max(640, dist(a.pos, b.pos) + 360);
      let tz = Math.min(1.5, Math.max(0.45, minDim / want));
      let tx = midX;
      let ty = midY;
      if (s.mode === 'won') {
        // Victoire : la caméra remonte vers le phare rallumé.
        tx = sc.altar.x;
        ty = sc.altar.y - 80;
        tz = Math.min(1.1, tz);
      }
      const sw = sc.w * CFG.tile;
      const sh = sc.h * CFG.tile;
      const hw = w / 2 / tz;
      const hh = h / 2 / tz;
      t.x = sw > hw * 2 ? Math.min(sw - hw, Math.max(hw, tx)) : sw / 2;
      t.y = sh > hh * 2 ? Math.min(sh - hh, Math.max(hh, ty)) : sh / 2;
      t.zoom = tz;
    } else {
      const want = Math.max(760, (raftR ?? raftRadius(s.raft.tiles)) * 2 + 420);
      t.zoom = Math.min(1.5, Math.max(0.42, minDim / want));
      t.x = midX * 0.35;
      t.y = midY * 0.35;
    }
    return t;
  }

  update(s: GameState, dt: number, w: number, h: number, raftR?: number): void {
    const t = this.aim(s, w, h, raftR);
    const snap = this.lastMode !== s.mode;
    this.lastMode = s.mode;
    const k = snap ? 1 : 1 - Math.exp(-dt * 4);
    this.x = lerp(this.x, t.x, k);
    this.y = lerp(this.y, t.y, k);
    this.zoom = lerp(this.zoom, t.zoom, snap ? 1 : 1 - Math.exp(-dt * 2));
  }

  /** Oublie la scène précédente : la prochaine mise à jour cadre net (image figée, changement de partie). */
  reset(): void {
    this.lastMode = '';
  }

  /** Rectangle du monde visible (objet réutilisé). */
  view(w: number, h: number): View {
    const hw = w / 2 / this.zoom;
    const hh = h / 2 / this.zoom;
    const v = this.v;
    v.x0 = this.x - hw;
    v.y0 = this.y - hh;
    v.x1 = this.x + hw;
    v.y1 = this.y + hh;
    return v;
  }
}
