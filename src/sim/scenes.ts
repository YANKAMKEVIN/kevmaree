import { CFG } from '../config';
import { range } from '../core/rng';
import { releaseHook } from './hook';
import { islandById, updateDiscovery } from './islands';
import { generateIsland } from './islandScene';
import type { GameState, IslandKind } from './types';

export function dockAt(s: GameState, id: IslandKind): void {
  const isl = islandById(s, id);
  const sc = generateIsland(id, s.seed);
  sc.solved = isl.done;
  sc.offered = isl.done;
  s.scene = sc;
  s.mode = 'island';
  isl.visited = true;
  s.raft.vel = { x: 0, y: 0 };
  s.raft.target = null;
  s.players.forEach((p, i) => {
    releaseHook(s, p);
    p.hookCharge = 0;
    p.task = null;
    p.buildSel = null;
    p.pos = { x: sc.dock.x + (i === 0 ? -26 : 26), y: sc.dock.y - 34 };
    p.vel = { x: 0, y: 0 };
    p.facing = { x: 0, y: -1 };
    if (p.state === 'swim') p.state = 'ok';
  });
  s.events.push({ type: 'dock', island: id });
}

export function undock(s: GameState): void {
  s.mode = 'sea';
  s.scene = null;
  s.players.forEach((p, i) => {
    p.pos = { x: i === 0 ? -20 : 20, y: 0 };
    p.vel = { x: 0, y: 0 };
    p.task = null;
  });
  // Laisse un répit avant le retour du Rôdeur.
  if (s.predator.mode === 'absent') s.predator.timer = Math.max(s.predator.timer, 25);
  else {
    s.predator.mode = 'absent';
    s.predator.timer = range(s.rng, 25, 40);
  }
  s.debris = [];
  s.debrisT = 0.5;
  s.events.push({ type: 'undock' });
}

/** Les deux joueurs debout chacun sur une dalle : l'autel s'ouvre. */
export function updatePlates(s: GameState, dt: number): void {
  const sc = s.scene;
  if (s.mode !== 'island' || !sc || sc.solved || !sc.offered) return;
  const [a, b] = s.players;
  const on = (pi: number, plate: number) => {
    const p = s.players[pi]!;
    const pl = sc.plates[plate]!;
    return p.state === 'ok' && Math.hypot(p.pos.x - pl.x, p.pos.y - pl.y) < CFG.island.plateRadius;
  };
  const both = a.state === 'ok' && b.state === 'ok' && ((on(0, 0) && on(1, 1)) || (on(0, 1) && on(1, 0)));
  sc.plateT = both ? sc.plateT + dt : Math.max(0, sc.plateT - dt * 2);
  if (sc.plateT >= CFG.island.plateHold) solveAltar(s);
}

export function plateOccupied(s: GameState, plate: number): boolean {
  const sc = s.scene;
  if (!sc) return false;
  const pl = sc.plates[plate]!;
  return s.players.some((p) => p.state === 'ok' && Math.hypot(p.pos.x - pl.x, p.pos.y - pl.y) < CFG.island.plateRadius);
}

export function solveAltar(s: GameState): void {
  const sc = s.scene!;
  const isl = islandById(s, sc.islandId);
  if (sc.islandId === 'phare') {
    if (s.fragments.length >= 3) {
      sc.solved = true;
      isl.done = true;
      s.mode = 'won';
      s.events.push({ type: 'win' });
    } else {
      sc.plateT = 0;
      s.events.push({ type: 'toast', text: 'toast.missingFragments' });
    }
    return;
  }
  sc.solved = true;
  isl.done = true;
  if (!s.fragments.includes(sc.islandId)) s.fragments.push(sc.islandId);
  s.events.push({ type: 'fragment', island: sc.islandId });
  updateDiscovery(s);
}
