import { CFG } from '../config';
import { add, dist, scale, type Vec } from '../core/vec';
import { partnerOf } from '../sim/actions';
import { relativeFlow } from '../sim/debris';
import { ISLAND_ORDER, dockableIsland, islandById, setTarget } from '../sim/islands';
import { chooseConsumable } from '../sim/players';
import { predatorDistance } from '../sim/predator';
import { hasStation, isEdge, key, parseKey, stationTiles, tileCenter } from '../sim/raft';
import { canCook } from '../sim/stations';
import type { GameState, Island, StationKind } from '../sim/types';
import { doBuild, nextBuild } from './build';
import { face, goTo, goToTile, nearestTileTo, throwHookAt, type Ctx } from './nav';

function nextIsland(s: GameState): Island | null {
  for (const id of ISLAND_ORDER) {
    const isl = islandById(s, id);
    if (!isl.done) return isl.discovered ? isl : null;
  }
  return null;
}

function stationNeedingHarvest(s: GameState): string | null {
  for (const kind of ['collecteur', 'brasero', 'filet'] as StationKind[]) {
    for (const k of stationTiles(s.raft.tiles, kind)) {
      const st = s.raft.tiles[k]!.station!;
      if (st.ready > 0 || st.caught.length > 0) return k;
      if (kind === 'brasero' && canCook(s, st)) return k;
    }
  }
  return null;
}

export function seaBrain(c: Ctx): void {
  const { s, p, m } = c;
  const partner = partnerOf(s, p);

  if (p.state === 'swim') {
    const k = nearestTileTo(s, p.pos);
    if (k) goToTile(c, k, 4);
    if (predatorDistance(s, p.pos) < CFG.attack.range) c.it.action = true;
    return;
  }
  if (partner.state === 'down') {
    if (dist(partner.pos, p.pos) < 50) {
      if (!p.task && p.hint === 'revive') c.it.action = true;
      return;
    }
    goTo(c, partner.pos, 40);
    return;
  }
  // Rôdeur
  const pr = s.predator;
  if ((pr.mode === 'bite' || pr.mode === 'circle') && predatorDistance(s, { x: 0, y: 0 }) < 520) {
    const d = predatorDistance(s, p.pos);
    if (d < CFG.attack.range) {
      face(c, pr.pos);
      if (p.hint === 'attack') c.it.action = true;
      return;
    }
    if (pr.mode === 'bite' || m.role === 'help') {
      if (!p.hook && d < CFG.hook.maxRange - 20 && (p.hookCharge > 0 || p.hookCd === 0)) {
        throwHookAt(c, pr.pos);
        return;
      }
      const k = nearestTileTo(s, pr.pos);
      if (k && !p.hook) goToTile(c, k, 10);
      if (pr.mode === 'bite') return;
    }
  }
  if (p.hook) {
    c.it.move = { x: 0, y: 0 };
    return;
  }
  // Besoins
  if ((p.thirst < 45 || p.hunger < 45) && chooseConsumable(s, p) && p.buildSel === null) {
    c.it.consume = true;
    return;
  }
  // Réparations
  const damaged = Object.keys(s.raft.tiles).find((k) => s.raft.tiles[k]!.hp < 70);
  if (damaged && s.inv.bois > 0) {
    if (goToTile(c, damaged, 12) && p.hint === 'repair') c.it.action = true;
    return;
  }
  // Stations
  const st = stationNeedingHarvest(s);
  if (st && (m.role === 'help' || !partner.ai || dist(p.pos, tileCenter(...parseKey(st))) < 140)) {
    if (goToTile(c, st, 10)) {
      if (p.hint && ['take.water', 'take.cooked', 'take.net', 'cook'].includes(p.hint)) c.it.action = true;
    }
    return;
  }
  if (m.role === 'lead') {
    // Accoster ?
    const target = nextIsland(s);
    const voile = stationTiles(s.raft.tiles, 'voile')[0];
    const dockable = dockableIsland(s);
    if (voile && dockable && !dockable.done && (dockable.id !== 'phare' || s.fragments.length >= 3)) {
      if (goToTile(c, voile, 10) && p.hint === 'dock') c.it.action = true;
      return;
    }
    // Construire
    const nb = nextBuild(s);
    if (nb && (nb !== 'plancher' || s.inv.bois >= 6 || hasStation(s.raft.tiles, 'voile')) && doBuild(c, nb)) return;
    if (p.buildSel !== null) {
      c.it.consume = true;
      return;
    }
    // Naviguer
    if (voile && target && s.raft.target !== target.id) {
      if (goToTile(c, voile, 10) && p.hint === 'map') setTarget(s, target.id);
      return;
    }
  }
  // Récupération des débris
  let best = null as null | { pos: Vec; d: number };
  for (const d of s.debris) {
    if (d.hookedBy.length > 0 && !(d.kind === 'coffre' && !d.hookedBy.includes(p.id))) continue;
    const dd = dist(d.pos, p.pos);
    const score = dd - (d.kind === 'coffre' ? 120 : 0) - (d.kind === 'ferraille' ? 60 : 0);
    if (!best || score < best.d) best = { pos: d.pos, d: score };
  }
  if (best) {
    const d = dist(best.pos, p.pos);
    const near = s.debris.find((x) => x.pos === best!.pos);
    if (d < CFG.hook.maxRange - 30 && p.hookCd === 0) {
      // Visée avec anticipation de la dérive.
      const flight = d / CFG.hook.speedOut;
      const lead = near ? add(best.pos, scale(add(relativeFlow(s), near.vel), flight)) : best.pos;
      throwHookAt(c, lead);
      return;
    }
    const k = nearestTileTo(s, best.pos);
    if (k && !goToTile(c, k, 14)) return;
  }
  // Pêche si un brasero attend
  if (hasStation(s.raft.tiles, 'brasero') && s.inv.poisson < 2) {
    if (p.task) return;
    const k = nearestTileTo(s, p.pos, (kk) => isEdge(s.raft.tiles, kk));
    if (k && goToTile(c, k, 6)) {
      const [i, j] = parseKey(k);
      const out = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].find(([di, dj]) => !s.raft.tiles[key(i + di!, j + dj!)]);
      if (out) face(c, tileCenter(i + out[0]!, j + out[1]!));
      if (p.hint === 'fish') c.it.action = true;
    }
    return;
  }
  // Rester près du centre
  const center = nearestTileTo(s, { x: p.id === 0 ? -20 : 20, y: 0 });
  if (center) goToTile(c, center, 20);
}
