import { CFG } from '../config';
import { add, dist, len, norm, scale, sub, type Vec } from '../core/vec';
import { buildTarget, partnerOf } from '../sim/actions';
import { relativeFlow } from '../sim/debris';
import { idleIntent, type Intent } from '../sim/intent';
import { ISLAND_ORDER, dockableIsland, islandById, setTarget } from '../sim/islands';
import { canAfford, OFFERINGS, RECIPES, type RecipeId } from '../sim/items';
import { chooseConsumable } from '../sim/players';
import { predatorDistance } from '../sim/predator';
import { canPlaceTile, hasStation, isEdge, key, parseKey, raftCount, stationTiles, tileCenter } from '../sim/raft';
import { plateOccupied } from '../sim/scenes';
import { canCook } from '../sim/stations';
import type { GameState, Island, ItemId, NodeKind, Player, StationKind } from '../sim/types';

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

export function createMemory(role: Role): AiMemory {
  return { role, stuckT: 0, lastPos: { x: 0, y: 0 }, sideStep: 0, islandT: 0, wanderT: 0 };
}

interface Ctx {
  s: GameState;
  p: Player;
  m: AiMemory;
  it: Intent;
}

function goTo(c: Ctx, target: Vec, tol = 8): boolean {
  const d = sub(target, c.p.pos);
  const l = len(d);
  if (l <= tol) return true;
  let dir = norm(d);
  if (c.m.sideStep > 0) dir = norm(add(dir, { x: -dir.y * 1.3, y: dir.x * 1.3 }));
  c.it.move = l < 30 ? scale(dir, Math.max(0.35, l / 30)) : dir;
  return false;
}

function face(c: Ctx, target: Vec): void {
  c.it.aim = norm(sub(target, c.p.pos));
}

function nearestTileTo(s: GameState, pt: Vec, filter?: (k: string) => boolean): string | null {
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

function goToTile(c: Ctx, k: string, tol = 8): boolean {
  const [i, j] = parseKey(k);
  return goTo(c, tileCenter(i, j), tol);
}

/** Lancer du grappin vers un point : charge puis relâche. Renvoie true si en cours. */
function throwHookAt(c: Ctx, target: Vec): void {
  const d = dist(target, c.p.pos);
  face(c, target);
  c.it.move = { x: 0, y: 0 };
  const k = Math.min(1, Math.max(0, (d - CFG.hook.minRange) / (CFG.hook.maxRange - CFG.hook.minRange)));
  const want = Math.max(0.02, k * CFG.hook.chargeTime);
  c.it.hook = c.p.hookCharge < want;
}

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

function nextBuild(s: GameState): RecipeId | null {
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

function doBuild(c: Ctx, recipe: RecipeId): boolean {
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

function seaBrain(c: Ctx): void {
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

function islandBrain(c: Ctx): void {
  const { s, p, m } = c;
  const sc = s.scene!;
  const partner = partnerOf(s, p);
  m.islandT += CFG.step;
  if (partner.state === 'down') {
    if (dist(partner.pos, p.pos) < 50) {
      if (!p.task && p.hint === 'revive') c.it.action = true;
    } else goTo(c, partner.pos, 40);
    return;
  }
  if ((p.thirst < 45 || p.hunger < 45) && chooseConsumable(s, p)) {
    c.it.consume = true;
    return;
  }
  if (p.task) return;
  const canSolve = !sc.solved && (sc.islandId !== 'phare' || s.fragments.length >= 3);
  const humanPartner = !partner.ai;
  const cost = OFFERINGS[sc.islandId];
  const missing = (Object.keys(cost) as ItemId[]).filter((k) => s.inv[k] < (cost[k] ?? 0));
  if (canSolve && !sc.offered) {
    if (missing.length === 0) {
      if (m.role === 'lead' || humanPartner) {
        if (goTo(c, sc.altar, 60) && p.hint === 'altar.offer') c.it.action = true;
        return;
      }
    } else if (m.islandT < 240) {
      harvestFor(c, missing);
      return;
    }
  }
  if (canSolve && sc.offered) {
    // Choisir une dalle : celle qui n'est pas occupée par l'équipier.
    let plate = m.role === 'lead' ? 0 : 1;
    if (humanPartner) {
      const partnerOn = [0, 1].find((i) => dist(partner.pos, sc.plates[i]!) < CFG.island.plateRadius);
      if (partnerOn === undefined) {
        // L'humain ne s'est pas encore placé : on l'attend près de l'autel en récoltant.
        const far = dist(partner.pos, sc.altar) > 260;
        if (far) {
          harvestNear(c, partner.pos);
          return;
        }
        plate = dist(p.pos, sc.plates[0]!) < dist(p.pos, sc.plates[1]!) ? 0 : 1;
        if (plateOccupied(s, plate) && dist(p.pos, sc.plates[plate]!) > CFG.island.plateRadius) plate = 1 - plate;
      } else plate = 1 - partnerOn;
    }
    goTo(c, sc.plates[plate]!, 6);
    return;
  }
  if (sc.solved || (!canSolve && m.islandT > 25)) {
    // Retour au radeau
    if (m.role === 'help' && humanPartner && dist(partner.pos, sc.dock) > 240) {
      harvestNear(c, partner.pos);
      return;
    }
    if (goTo(c, sc.dock, 20) && p.hint === 'undock' && m.role === 'lead') c.it.action = true;
    return;
  }
  harvestNear(c, m.role === 'help' && humanPartner ? partner.pos : p.pos);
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

function harvestFor(c: Ctx, missing: ItemId[]): void {
  const kinds = new Set(missing.flatMap((k) => NODE_FOR[k] ?? []));
  harvestNear(c, c.p.pos, (n) => kinds.has(n));
}

function harvestNear(c: Ctx, around: Vec, filter?: (k: NodeKind) => boolean): void {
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

/** Calcule l'intention d'un joueur piloté par l'IA. */
export function think(s: GameState, p: Player, m: AiMemory): Intent {
  const c: Ctx = { s, p, m, it: idleIntent() };
  if (p.state === 'down' || s.mode === 'won' || s.mode === 'lost') return c.it;
  if (s.mode === 'sea') seaBrain(c);
  else islandBrain(c);
  if (s.mode !== 'island') m.islandT = 0;

  // Anti-blocage : si on veut bouger mais qu'on n'avance pas, on contourne.
  const moved = dist(p.pos, m.lastPos);
  if (len(c.it.move) > 0.5 && moved < 0.4) m.stuckT += CFG.step;
  else m.stuckT = Math.max(0, m.stuckT - CFG.step * 2);
  if (m.stuckT > 0.6) {
    m.sideStep = 0.5;
    m.stuckT = 0;
  }
  m.sideStep = Math.max(0, m.sideStep - CFG.step);
  m.lastPos = { ...p.pos };
  return c.it;
}
