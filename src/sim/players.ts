import { CFG } from '../config';
import { clamp, clampLen, len, norm, type Vec } from '../core/vec';
import { DRINK_ORDER, FOOD, FOOD_ORDER } from './items';
import type { Intent } from './intent';
import { tileAt } from './raft';
import { isWalkableIsland, resolveNodeCollisions, groundAt } from './islandScene';
import type { GameState, ItemId, Player } from './types';

export function createPlayer(id: 0 | 1, ai: boolean): Player {
  return {
    id,
    pos: { x: id === 0 ? -20 : 20, y: 10 },
    vel: { x: 0, y: 0 },
    facing: { x: id === 0 ? -1 : 1, y: 0 },
    hunger: 85,
    thirst: 80,
    health: 100,
    state: 'ok',
    downedT: 0,
    hook: null,
    hookCharge: 0,
    hookCd: 0,
    attackCd: 0,
    task: null,
    buildSel: null,
    hint: null,
    ai,
  };
}

export function isActive(p: Player): boolean {
  return p.state !== 'down';
}

/** Le point est-il praticable pour ce joueur dans la scène courante ? */
function walkable(s: GameState, p: Player, pt: Vec): boolean {
  if (s.mode === 'island' && s.scene) return isWalkableIsland(s.scene, pt);
  if (p.state === 'swim') return true;
  return tileAt(s.raft.tiles, pt) !== null;
}

export function movePlayer(s: GameState, p: Player, intent: Intent, dt: number): void {
  if (p.state === 'down') {
    p.vel = { x: 0, y: 0 };
    return;
  }
  const m = clampLen(intent.move, 1);
  if (len(m) > 0.15) {
    p.facing = norm(m);
    if (p.task) p.task = null; // bouger annule la pêche / le soin
  }
  if (intent.aim && len(intent.aim) > 0.3) p.facing = norm(intent.aim);
  const speed = (p.state === 'swim' ? CFG.player.swimSpeed : CFG.player.speed) * (p.hookCharge > 0 ? 0.55 : 1);
  const target = p.task !== null ? { x: 0, y: 0 } : { x: m.x * speed, y: m.y * speed };
  const a = CFG.player.accel * dt;
  p.vel.x += clamp(target.x - p.vel.x, -a, a);
  p.vel.y += clamp(target.y - p.vel.y, -a, a);

  // Déplacement axe par axe pour glisser le long des bords.
  const margin = 6;
  const nx = p.pos.x + p.vel.x * dt;
  const probeX = { x: nx + Math.sign(p.vel.x) * margin, y: p.pos.y };
  if (p.vel.x !== 0 && walkable(s, p, probeX)) p.pos.x = nx;
  else p.vel.x = 0;
  const ny = p.pos.y + p.vel.y * dt;
  const probeY = { x: p.pos.x, y: ny + Math.sign(p.vel.y) * margin };
  if (p.vel.y !== 0 && walkable(s, p, probeY)) p.pos.y = ny;
  else p.vel.y = 0;

  if (s.mode === 'island' && s.scene) resolveNodeCollisions(s.scene, p.pos, CFG.player.radius);

  // Nageur qui remonte sur une case.
  if (s.mode === 'sea' && p.state === 'swim' && tileAt(s.raft.tiles, p.pos)) {
    p.state = 'ok';
  }
}

/** Vérifie si un joueur « ok » se retrouve sans sol sous les pieds (case détruite, vague). */
export function checkFooting(s: GameState, p: Player): void {
  if (s.mode !== 'sea' || p.state !== 'ok') return;
  if (!tileAt(s.raft.tiles, p.pos)) {
    p.state = 'swim';
    p.task = null;
    p.buildSel = null;
    s.events.push({ type: 'splash', pos: { ...p.pos } });
  }
}

export function updateNeeds(s: GameState, p: Player, dt: number): void {
  if (p.state === 'down') {
    p.downedT += dt;
    return;
  }
  const w = s.weather.kind;
  const thirstMult = (p.state === 'swim' ? CFG.needs.swimThirstMult : 1) * (w === 'pluie' || w === 'orage' ? 0.7 : 1);
  const hungerMult = w === 'orage' ? 1.15 : 1;
  p.hunger = clamp(p.hunger - CFG.needs.hungerPerSec * hungerMult * dt, 0, CFG.player.maxStat);
  p.thirst = clamp(p.thirst - CFG.needs.thirstPerSec * thirstMult * dt, 0, CFG.player.maxStat);
  let dmg = 0;
  if (p.hunger <= 0) dmg += CFG.needs.starveDamage;
  if (p.thirst <= 0) dmg += CFG.needs.starveDamage;
  if (s.mode === 'island' && s.scene && groundAt(s.scene, p.pos) === 4) dmg += 9;
  if (dmg > 0) p.health -= dmg * dt;
  else if (p.hunger > CFG.needs.regenThreshold && p.thirst > CFG.needs.regenThreshold)
    p.health = Math.min(CFG.player.maxStat, p.health + CFG.needs.regen * dt);
  if (p.health <= 0) knockDown(s, p);
}

export function damagePlayer(s: GameState, p: Player, amount: number): void {
  if (p.state === 'down') return;
  p.health -= amount;
  if (p.health <= 0) knockDown(s, p);
}

export function knockDown(s: GameState, p: Player): void {
  p.health = 0;
  p.state = 'down';
  p.downedT = 0;
  p.hook = null;
  p.hookCharge = 0;
  p.task = null;
  p.buildSel = null;
  s.events.push({ type: 'down', p: p.id });
}

export function revive(s: GameState, p: Player): void {
  p.state = s.mode === 'sea' && !tileAt(s.raft.tiles, p.pos) ? 'swim' : 'ok';
  p.health = 45;
  p.hunger = Math.max(p.hunger, 25);
  p.thirst = Math.max(p.thirst, 25);
  p.downedT = 0;
  s.stats.revives++;
  s.events.push({ type: 'revive', p: p.id });
}

/** Choisit ce qu'il faut consommer : boire si la soif est plus pressante, sinon manger. */
export function chooseConsumable(s: GameState, p: Player): ItemId | null {
  const drink = DRINK_ORDER.find((id) => s.inv[id] > 0) ?? null;
  const food = FOOD_ORDER.find((id) => s.inv[id] > 0) ?? null;
  if (p.thirst <= p.hunger) return drink ?? food;
  return food ?? drink;
}

export function consume(s: GameState, p: Player): ItemId | null {
  if (p.state === 'down') return null;
  const id = chooseConsumable(s, p);
  if (!id) {
    s.events.push({ type: 'toast', text: 'toast.nothingToEat' });
    return null;
  }
  const f = FOOD[id]!;
  s.inv[id]--;
  p.hunger = clamp(p.hunger + f.hunger, 0, CFG.player.maxStat);
  p.thirst = clamp(p.thirst + f.thirst, 0, CFG.player.maxStat);
  s.stats.eaten++;
  s.events.push({ type: 'eat', p: p.id, item: id });
  return id;
}

/** Les deux naufragés ne se superposent pas : poussée douce, sans jamais quitter le sol. */
export function separatePlayers(s: GameState): void {
  const [a, b] = s.players;
  if (!a || !b || a.state === 'down' || b.state === 'down') return;
  const dx = b.pos.x - a.pos.x;
  const dy = b.pos.y - a.pos.y;
  const d = Math.hypot(dx, dy);
  const min = CFG.player.radius * 1.6;
  if (d >= min) return;
  const n = d > 0.01 ? { x: dx / d, y: dy / d } : { x: 1, y: 0 };
  const push = (min - d) / 2;
  const na = { x: a.pos.x - n.x * push, y: a.pos.y - n.y * push };
  const nb = { x: b.pos.x + n.x * push, y: b.pos.y + n.y * push };
  if (walkable(s, a, na)) a.pos = na;
  if (walkable(s, b, nb)) b.pos = nb;
}
