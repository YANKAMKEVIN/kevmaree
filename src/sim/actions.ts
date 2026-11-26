import { CFG } from '../config';
import { chance, int } from '../core/rng';
import { add, dist, scale } from '../core/vec';
import { nearestDebris, collectDebris } from './debris';
import { addItems, canAfford, OFFERINGS, pay, RECIPES, type RecipeId } from './items';
import { dockableIsland } from './islands';
import { hurtPredator, predatorDistance } from './predator';
import { canPlaceTile, frontTile, hasStation, key, newStation, tileAt, tileCenter, tileCoord } from './raft';
import { revive } from './players';
import { canCook, harvestStation, startCooking } from './stations';
import { dockAt, undock } from './scenes';
import type { GameState, Inventory, Player, ResourceNode, Station, StationKind, Tile } from './types';

/** Clé d'indice affichée au-dessus du joueur (traduite par l'interface). */
export type HintKey =
  | 'build.place'
  | 'build.noRes'
  | 'build.invalid'
  | 'build.unique'
  | 'revive'
  | 'attack'
  | 'take.water'
  | 'take.cooked'
  | 'take.net'
  | 'cook'
  | 'wait.collector'
  | 'wait.brazier'
  | 'wait.net'
  | 'dock'
  | 'map'
  | 'repair'
  | 'grab'
  | 'fish'
  | 'undock'
  | 'undock.wait'
  | 'harvest.palmier'
  | 'harvest.rocher'
  | 'harvest.buisson'
  | 'open.coffre'
  | 'altar'
  | 'altar.offer'
  | 'altar.need'
  | 'altar.fragments';

export interface ContextAction {
  hint: HintKey;
  run: (() => void) | null;
}

export interface BuildTarget {
  recipe: RecipeId;
  i: number;
  j: number;
  valid: boolean;
  affordable: boolean;
}

export function partnerOf(s: GameState, p: Player): Player {
  return s.players[p.id === 0 ? 1 : 0];
}

export function buildTarget(s: GameState, p: Player): BuildTarget | null {
  if (p.buildSel === null || s.mode !== 'sea' || p.state !== 'ok') return null;
  const r = RECIPES[p.buildSel]!;
  const affordable = canAfford(s.inv, r.cost);
  if (r.place === 'adjacent') {
    const [i, j] = frontTile(p.pos, p.facing);
    return { recipe: r.id, i, j, valid: canPlaceTile(s.raft.tiles, i, j), affordable };
  }
  const [i, j] = tileCoord(p.pos);
  const t = s.raft.tiles[key(i, j)];
  const uniqueOk = !r.unique || !hasStation(s.raft.tiles, r.id as StationKind);
  return { recipe: r.id, i, j, valid: !!t && !t.station && uniqueOk, affordable };
}

function placeBuild(s: GameState, p: Player, bt: BuildTarget): void {
  const r = RECIPES.find((x) => x.id === bt.recipe)!;
  if (!pay(s.inv, r.cost)) return;
  if (r.place === 'adjacent') {
    s.raft.tiles[key(bt.i, bt.j)] = { hp: CFG.tileHp, station: null };
  } else {
    s.raft.tiles[key(bt.i, bt.j)]!.station = newStation(r.id as StationKind);
    p.buildSel = null;
  }
  s.stats.built++;
  s.events.push({ type: 'build', what: r.id, pos: tileCenter(bt.i, bt.j) });
}

function stationAction(s: GameState, p: Player, st: Station): ContextAction | null {
  switch (st.kind) {
    case 'collecteur':
      return st.ready > 0 ? { hint: 'take.water', run: () => collect(s, p, harvestStation(s, st)) } : { hint: 'wait.collector', run: null };
    case 'brasero':
      if (st.ready > 0) return { hint: 'take.cooked', run: () => collect(s, p, harvestStation(s, st)) };
      if (canCook(s, st)) return { hint: 'cook', run: () => void startCooking(s, st) };
      return { hint: 'wait.brazier', run: null };
    case 'filet':
      return st.caught.length > 0 ? { hint: 'take.net', run: () => collect(s, p, harvestStation(s, st)) } : { hint: 'wait.net', run: null };
    case 'voile': {
      const isl = dockableIsland(s);
      if (isl && !isl.done) return { hint: 'dock', run: () => dockAt(s, isl.id) };
      return { hint: 'map', run: () => s.events.push({ type: 'openMap', p: p.id }) };
    }
    default:
      return null;
  }
}

function collect(s: GameState, p: Player, items: Partial<Inventory>): void {
  s.events.push({ type: 'collect', p: p.id, items, pos: { ...p.pos } });
}

function nearbyStation(s: GameState, p: Player): Station | null {
  const here = tileAt(s.raft.tiles, p.pos);
  if (here?.station && here.station.kind !== 'lanterne') return here.station;
  const [fi, fj] = frontTile(p.pos, p.facing);
  const front: Tile | undefined = s.raft.tiles[key(fi, fj)];
  if (front?.station && front.station.kind !== 'lanterne' && dist(p.pos, tileCenter(fi, fj)) < CFG.tile * 1.05) return front.station;
  return null;
}

function nearestNode(s: GameState, p: Player): ResourceNode | null {
  if (!s.scene) return null;
  let best: ResourceNode | null = null;
  let bd = 62;
  for (const n of s.scene.nodes) {
    if (n.uses <= 0) continue;
    const d = dist(n.pos, p.pos);
    if (d < bd) {
      bd = d;
      best = n;
    }
  }
  return best;
}

export function harvestNode(s: GameState, p: Player, n: ResourceNode): void {
  if (n.kind === 'mare') {
    p.task = { kind: 'fish', t: 0, node: n.id };
    return;
  }
  const loot: Partial<Inventory> = {};
  switch (n.kind) {
    case 'palmier':
      loot.bois = 2;
      loot.fibre = 1;
      if (chance(s.rng, 0.6)) loot.coco = 1;
      break;
    case 'rocher':
      loot.pierre = 1;
      loot.ferraille = chance(s.rng, 0.6) ? 1 : 0;
      break;
    case 'buisson':
      loot.baie = 2;
      break;
    case 'coffre':
      loot.ferraille = int(s.rng, 2, 3);
      loot.fibre = int(s.rng, 2, 3);
      loot.bois = int(s.rng, 2, 4);
      loot.eau = int(s.rng, 1, 2);
      break;
    default:
      break;
  }
  n.uses--;
  addItems(s.inv, loot);
  s.events.push({ type: 'harvest', p: p.id, node: n.kind, pos: { ...n.pos } });
  s.events.push({ type: 'collect', p: p.id, items: loot, pos: { ...n.pos } });
}

export function contextAction(s: GameState, p: Player): ContextAction | null {
  if (p.state === 'down') return null;
  const partner = partnerOf(s, p);

  if (s.mode === 'sea' && p.buildSel !== null) {
    const bt = buildTarget(s, p);
    if (!bt) return null;
    const r = RECIPES[p.buildSel]!;
    if (r.unique && hasStation(s.raft.tiles, r.id as StationKind)) return { hint: 'build.unique', run: null };
    if (!bt.affordable) return { hint: 'build.noRes', run: null };
    if (!bt.valid) return { hint: 'build.invalid', run: null };
    return { hint: 'build.place', run: () => placeBuild(s, p, bt) };
  }

  if (partner.state === 'down' && dist(partner.pos, p.pos) < 72) {
    return { hint: 'revive', run: () => (p.task = { kind: 'revive', t: 0 }) };
  }

  if (s.mode === 'sea') {
    if (p.attackCd <= 0 && predatorDistance(s, p.pos) < CFG.attack.range) {
      return {
        hint: 'attack',
        run: () => {
          hurtPredator(s, CFG.attack.damage);
          p.attackCd = CFG.attack.cooldown;
        },
      };
    }
    if (p.state === 'swim') return null;
    const st = nearbyStation(s, p);
    if (st) {
      const a = stationAction(s, p, st);
      if (a) return a;
    }
    const here = tileAt(s.raft.tiles, p.pos);
    if (here && here.hp < CFG.tileHp - 5 && s.inv.bois > 0) {
      return {
        hint: 'repair',
        run: () => {
          s.inv.bois--;
          here.hp = CFG.tileHp;
          s.events.push({ type: 'build', what: 'repair', pos: { ...p.pos } });
        },
      };
    }
    const d = nearestDebris(s, p.pos, 54);
    if (d && d.hookedBy.length === 0) return { hint: 'grab', run: () => collectDebris(s, d, p.id) };
    const front = add(p.pos, scale(p.facing, 44));
    if (!tileAt(s.raft.tiles, front)) return { hint: 'fish', run: () => (p.task = { kind: 'fish', t: 0 }) };
    return null;
  }

  if (s.mode === 'island' && s.scene) {
    const sc = s.scene;
    if (dist(p.pos, sc.dock) < 70) {
      const ready = partner.state !== 'down' && dist(partner.pos, sc.dock) < 230;
      return ready ? { hint: 'undock', run: () => undock(s) } : { hint: 'undock.wait', run: null };
    }
    const n = nearestNode(s, p);
    if (n) {
      const hint: HintKey = n.kind === 'mare' ? 'fish' : n.kind === 'coffre' ? 'open.coffre' : (`harvest.${n.kind}` as HintKey);
      return { hint, run: () => harvestNode(s, p, n) };
    }
    if (!sc.solved && dist(p.pos, sc.altar) < 100) {
      if (sc.offered) return { hint: 'altar', run: null };
      if (sc.islandId === 'phare' && s.fragments.length < 3) return { hint: 'altar.fragments', run: null };
      const cost = OFFERINGS[sc.islandId];
      if (!canAfford(s.inv, cost)) return { hint: 'altar.need', run: null };
      return {
        hint: 'altar.offer',
        run: () => {
          pay(s.inv, cost);
          sc.offered = true;
          s.events.push({ type: 'offer', island: sc.islandId });
        },
      };
    }
  }
  return null;
}

/** Fait avancer les tâches longues (pêche, soin). */
export function updateTask(s: GameState, p: Player, dt: number): void {
  const t = p.task;
  if (!t) return;
  if (p.state === 'down') {
    p.task = null;
    return;
  }
  t.t += dt;
  if (t.kind === 'revive') {
    const partner = partnerOf(s, p);
    if (partner.state !== 'down' || dist(partner.pos, p.pos) > 90) {
      p.task = null;
      return;
    }
    if (t.t >= CFG.player.reviveTime) {
      p.task = null;
      revive(s, partner);
    }
  } else if (t.kind === 'fish') {
    if (t.t >= CFG.fishing.time) {
      p.task = null;
      const node = t.node !== undefined ? s.scene?.nodes.find((n) => n.id === t.node) : undefined;
      const ok = node ? true : chance(s.rng, CFG.fishing.successChance);
      if (node) node.uses--;
      if (ok) {
        s.inv.poisson++;
        s.stats.fish++;
      }
      s.events.push({ type: 'fish', p: p.id, ok });
    }
  }
}

