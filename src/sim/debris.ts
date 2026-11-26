import { CFG } from '../config';
import { chance, int, range, weighted } from '../core/rng';
import { add, dist, fromAngle, len, norm, scale, sub, type Vec } from '../core/vec';
import { addItems } from './items';
import type { Debris, DebrisKind, GameState, Inventory } from './types';

/** Courant de surface dans le repère du radeau : dérive des débris moins vitesse du radeau. */
export function relativeFlow(s: GameState): Vec {
  const w = s.weather;
  const drift = fromAngle(w.windDir, CFG.debris.flow * (0.6 + w.wind * 0.8));
  return sub(drift, s.raft.vel);
}

export function spawnDebris(s: GameState, kind?: DebrisKind, at?: Vec): Debris {
  const flow = relativeFlow(s);
  const dir = len(flow) > 1 ? norm(flow) : fromAngle(range(s.rng, 0, Math.PI * 2));
  const base = Math.atan2(-dir.y, -dir.x);
  const a = base + range(s.rng, -0.9, 0.9);
  const k =
    kind ??
    weighted<DebrisKind>(s.rng, [
      ['bois', 44],
      ['fibre', 28],
      ['ferraille', 12],
      ['coco', 12],
      ['baril', 6],
      ['coffre', 3],
    ]);
  const d: Debris = {
    id: s.nextId++,
    kind: k,
    pos: at ? { ...at } : fromAngle(a, CFG.debris.spawnDist),
    vel: fromAngle(range(s.rng, 0, Math.PI * 2), range(s.rng, 2, 8)),
    bob: range(s.rng, 0, Math.PI * 2),
    hookedBy: [],
  };
  s.debris.push(d);
  return d;
}

export function updateDebris(s: GameState, dt: number): void {
  if (s.mode !== 'sea') return;
  const storm = s.weather.kind === 'orage' ? 1.5 : 1;
  s.debrisT -= dt * storm;
  if (s.debrisT <= 0) {
    s.debrisT = CFG.debris.spawnEvery * range(s.rng, 0.6, 1.4);
    if (s.debris.length < CFG.debris.max) spawnDebris(s);
  }
  const flow = relativeFlow(s);
  for (const d of s.debris) {
    d.bob += dt * 2;
    // Nettoie les attaches orphelines (grappin disparu).
    if (d.hookedBy.length) d.hookedBy = d.hookedBy.filter((pid) => s.players[pid]?.hook?.debrisId === d.id);
    if (d.hookedBy.length > 0) continue; // tiré par un grappin
    d.pos = add(d.pos, scale(add(flow, d.vel), dt));
  }
  s.debris = s.debris.filter((d) => len(d.pos) < CFG.debris.despawnDist || d.hookedBy.length > 0);
}

export function debrisLoot(s: GameState, kind: DebrisKind): Partial<Inventory> {
  switch (kind) {
    case 'bois':
      return { bois: int(s.rng, 1, 2) };
    case 'fibre':
      return { fibre: int(s.rng, 1, 2) };
    case 'ferraille':
      return { ferraille: 1 };
    case 'coco':
      return { coco: 1 };
    case 'baril':
      return chance(s.rng, 0.5) ? { eau: 2 } : { fibre: 2, bois: 1 };
    case 'coffre':
      return { bois: int(s.rng, 2, 3), ferraille: int(s.rng, 1, 2), fibre: int(s.rng, 1, 2), eau: chance(s.rng, 0.5) ? 1 : 0 };
  }
}

export function collectDebris(s: GameState, d: Debris, p: number): void {
  const loot = debrisLoot(s, d.kind);
  addItems(s.inv, loot);
  s.stats.hooked++;
  s.debris = s.debris.filter((x) => x.id !== d.id);
  s.events.push({ type: 'collect', p, items: loot, pos: { ...d.pos } });
}

export function nearestDebris(s: GameState, from: Vec, maxDist: number): Debris | null {
  let best: Debris | null = null;
  let bd = maxDist;
  for (const d of s.debris) {
    const dd = dist(d.pos, from);
    if (dd < bd) {
      bd = dd;
      best = d;
    }
  }
  return best;
}

/** Remplit la mer au départ : des débris déjà en route, du large jusqu'à portée de grappin. */
export function seedDebris(s: GameState, count: number): void {
  for (let i = 0; i < count; i++) {
    const d = spawnDebris(s);
    const k = range(s.rng, 0.28, 0.95);
    d.pos = scale(d.pos, k);
  }
}
