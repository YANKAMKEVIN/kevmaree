import { CFG } from '../config';
import { add, dist, len, norm, scale, sub, type Vec } from '../core/vec';
import type { Intent } from '../sim/intent';
import { parseKey, tileCenter } from '../sim/raft';
import type { GameState, ItemId, NodeKind, Player } from '../sim/types';

/** Rôle : « lead » prend les décisions (construire, naviguer) ; « help » est un équipier. */
export type Role = 'lead' | 'help';

export interface AiMemory {
  role: Role;
  stuckT: number;
  lastPos: Vec;
  sideStep: number;
  islandT: number;
  wanderT: number;
}

/** Contexte d'une décision : état, joueur piloté, mémoire et intention en cours de construction. */
export interface Ctx {
  s: GameState;
  p: Player;
  m: AiMemory;
  it: Intent;
}

export function goTo(c: Ctx, target: Vec, tol = 8): boolean {
  const d = sub(target, c.p.pos);
  const l = len(d);
  if (l <= tol) return true;
  let dir = norm(d);
  if (c.m.sideStep > 0) dir = norm(add(dir, { x: -dir.y * 1.3, y: dir.x * 1.3 }));
  c.it.move = l < 30 ? scale(dir, Math.max(0.35, l / 30)) : dir;
  return false;
}

export function face(c: Ctx, target: Vec): void {
  c.it.aim = norm(sub(target, c.p.pos));
}

export function nearestTileTo(s: GameState, pt: Vec, filter?: (k: string) => boolean): string | null {
  let best: string | null = null;
  let bd = Infinity;
  for (const k of Object.keys(s.raft.tiles)) {
    if (filter && !filter(k)) continue;
    const [i, j] = parseKey(k);
    const d = dist(tileCenter(i, j), pt);
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  return best;
}

export function goToTile(c: Ctx, k: string, tol = 8): boolean {
  const [i, j] = parseKey(k);
  return goTo(c, tileCenter(i, j), tol);
}

/** Lancer du grappin vers un point : charge puis relâche. Renvoie true si en cours. */
export function throwHookAt(c: Ctx, target: Vec): void {
  const d = dist(target, c.p.pos);
  face(c, target);
  c.it.move = { x: 0, y: 0 };
  const k = Math.min(1, Math.max(0, (d - CFG.hook.minRange) / (CFG.hook.maxRange - CFG.hook.minRange)));
  const want = Math.max(0.02, k * CFG.hook.chargeTime);
  c.it.hook = c.p.hookCharge < want;
}

const NODE_FOR: Record<string, NodeKind[]> = {
  coco: ['palmier'],
  fibre: ['palmier'],
  bois: ['palmier'],
  pierre: ['rocher'],
  ferraille: ['rocher', 'coffre'],
  poisson: ['mare'],
  baie: ['buisson'],
};

export function harvestFor(c: Ctx, missing: ItemId[]): void {
  const kinds = new Set(missing.flatMap((k) => NODE_FOR[k] ?? []));
  harvestNear(c, c.p.pos, (n) => kinds.has(n));
}

export function harvestNear(c: Ctx, around: Vec, filter?: (k: NodeKind) => boolean): void {
  const { s, p } = c;
  const sc = s.scene!;
  let best = null as null | { pos: Vec; d: number };
  for (const n of sc.nodes) {
    if (n.uses <= 0 || (filter && !filter(n.kind))) continue;
    const d = dist(n.pos, around) + dist(n.pos, p.pos) * 0.5;
    if ((filter || d < 600) && (!best || d < best.d)) best = { pos: n.pos, d };
  }
  if (!best) {
    goTo(c, add(around, { x: p.id === 0 ? -50 : 50, y: 30 }), 30);
    return;
  }
  if (goTo(c, best.pos, 40)) {
    face(c, best.pos);
    if (p.hint && (p.hint.startsWith('harvest') || p.hint === 'open.coffre' || p.hint === 'fish')) c.it.action = true;
  }
}

