import { CFG } from '../config';
import { range, type RngState } from '../core/rng';
import { add, angleDiff, approach, dist, fromAngle, len, norm, scale, sub } from '../core/vec';
import { hasStation } from './raft';
import type { GameState, Island, IslandKind } from './types';

export const ISLAND_ORDER: readonly IslandKind[] = ['palmes', 'recifs', 'braise', 'phare'];

/** Place les îles en chapelet autour du point de départ. */
export function createIslands(rng: RngState): Island[] {
  const out: Island[] = [];
  let pos = { x: 0, y: 0 };
  let a = range(rng, 0, Math.PI * 2);
  const gaps = [3400, 5000, 6000, 6600];
  ISLAND_ORDER.forEach((id, i) => {
    a += range(rng, -1.1, 1.1);
    pos = add(pos, fromAngle(a, gaps[i]! * range(rng, 0.92, 1.08)));
    out.push({ id, pos: { ...pos }, radius: id === 'phare' ? 200 : 280, discovered: i === 0, visited: false, done: false });
  });
  return out;
}

export function islandById(s: GameState, id: IslandKind): Island {
  const isl = s.islands.find((i) => i.id === id);
  if (!isl) throw new Error(`Île inconnue : ${id}`);
  return isl;
}

/** Île dont le radeau est assez proche pour accoster. */
export function dockableIsland(s: GameState): Island | null {
  for (const isl of s.islands) {
    if (!isl.discovered) continue;
    if (dist(isl.pos, s.raft.world) < isl.radius + CFG.sail.dockDistance) return isl;
  }
  return null;
}

export function sightRadius(s: GameState): number {
  return s.weather.kind === 'brume' ? CFG.world.fogSightRadius : CFG.world.sightRadius;
}

/** Une île est découverte quand elle est en vue ET que l'histoire l'a révélée (île précédente terminée). */
export function updateDiscovery(s: GameState): void {
  ISLAND_ORDER.forEach((id, i) => {
    const isl = islandById(s, id);
    if (isl.discovered) return;
    const prevDone = i === 0 || islandById(s, ISLAND_ORDER[i - 1]!).done;
    if (!prevDone) return;
    if (id === 'phare' && s.fragments.length < 3) return;
    isl.discovered = true;
    s.events.push({ type: 'discover', island: id });
  });
}

export function setTarget(s: GameState, id: IslandKind | null): boolean {
  if (id === null) {
    s.raft.target = null;
    return true;
  }
  const isl = islandById(s, id);
  if (!isl.discovered) return false;
  s.raft.target = id;
  return true;
}

/** Vitesse du radeau : avec voile on suit le cap, sinon on dérive au gré du vent. */
export function updateSailing(s: GameState, dt: number): void {
  if (s.mode !== 'sea') {
    s.raft.vel = { x: 0, y: 0 };
    return;
  }
  const w = s.weather;
  let want = fromAngle(w.windDir, CFG.sail.driftSpeed * (0.4 + w.wind));
  if (s.raft.target && hasStation(s.raft.tiles, 'voile')) {
    const isl = islandById(s, s.raft.target);
    const to = sub(isl.pos, s.raft.world);
    const d = len(to);
    if (d < isl.radius + CFG.sail.dockDistance * 0.6) {
      want = { x: 0, y: 0 };
    } else {
      const heading = Math.atan2(to.y, to.x);
      const align = Math.cos(angleDiff(heading, w.windDir));
      const factor = 0.35 + 0.65 * Math.max(0, align);
      const speed = CFG.sail.baseSpeed + CFG.sail.windSpeed * w.wind * factor;
      want = scale(norm(to), Math.min(speed, d));
    }
  }
  const k = dt * 0.6;
  s.raft.vel.x = approach(s.raft.vel.x, want.x, Math.abs(want.x - s.raft.vel.x) * k + 0.5 * dt);
  s.raft.vel.y = approach(s.raft.vel.y, want.y, Math.abs(want.y - s.raft.vel.y) * k + 0.5 * dt);
  s.raft.world = add(s.raft.world, scale(s.raft.vel, dt));
}
