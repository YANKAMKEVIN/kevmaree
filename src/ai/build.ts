import { dist } from '../core/vec';
import { buildTarget } from '../sim/actions';
import { canAfford, RECIPES, type RecipeId } from '../sim/items';
import { canPlaceTile, isEdge, parseKey, raftCount, tileCenter } from '../sim/raft';
import type { GameState } from '../sim/types';
import { face, goToTile, nearestTileTo, type Ctx } from './nav';

const BUILD_PLAN: readonly RecipeId[] = [
  'collecteur',
  'voile',
  'plancher',
  'plancher',
  'brasero',
  'plancher',
  'filet',
  'plancher',
  'lanterne',
  'plancher',
  'plancher',
  'collecteur',
  'plancher',
  'plancher',
];

export function nextBuild(s: GameState): RecipeId | null {
  const counts: Record<string, number> = {};
  for (const t of Object.values(s.raft.tiles)) if (t.station) counts[t.station.kind] = (counts[t.station.kind] ?? 0) + 1;
  counts.plancher = raftCount(s.raft.tiles) - 9;
  const seen: Record<string, number> = {};
  for (const r of BUILD_PLAN) {
    seen[r] = (seen[r] ?? 0) + 1;
    if ((counts[r] ?? 0) < seen[r]!) return r;
  }
  return null;
}

export function doBuild(c: Ctx, recipe: RecipeId): boolean {
  const { s, p } = c;
  const idx = RECIPES.findIndex((r) => r.id === recipe);
  const r = RECIPES[idx]!;
  if (!canAfford(s.inv, r.cost)) return false;
  if (r.place === 'here') {
    // Station : case sans station, de préférence intérieure.
    const pref = (k: string) => !s.raft.tiles[k]!.station && !isEdge(s.raft.tiles, k);
    const any = (k: string) => !s.raft.tiles[k]!.station;
    const k = nearestTileTo(s, recipe === 'voile' ? { x: 0, y: 0 } : p.pos, pref) ?? nearestTileTo(s, p.pos, any);
    if (!k) return false;
    if (!goToTile(c, k, 10)) {
      if (p.buildSel !== null) c.it.consume = true; // referme le menu en marchant
      return true;
    }
  } else {
    // Plancher : trouver une case libre adjacente au radeau et se placer à côté.
    let best: { from: string; i: number; j: number; d: number } | null = null;
    for (const k of Object.keys(s.raft.tiles)) {
      const [i, j] = parseKey(k);
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        if (!canPlaceTile(s.raft.tiles, i + di, j + dj)) continue;
        const d = Math.hypot(i + di, j + dj) * 100 + dist(tileCenter(i, j), p.pos) * 0.1;
        if (!best || d < best.d) best = { from: k, i: i + di, j: j + dj, d };
      }
    }
    if (!best) return false;
    if (!goToTile(c, best.from, 6)) {
      if (p.buildSel !== null) c.it.consume = true;
      return true;
    }
    face(c, tileCenter(best.i, best.j));
  }
  if (p.buildSel !== idx) {
    c.it.build = true;
    return true;
  }
  const bt = buildTarget(s, { ...p, facing: c.it.aim ?? p.facing });
  if (bt && bt.valid && bt.affordable && p.hint === 'build.place') c.it.action = true;
  return true;
}
