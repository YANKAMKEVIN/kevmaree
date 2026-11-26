import { CFG } from '../config';
import { pick, range } from '../core/rng';
import { add, angleDiff, dist, fromAngle, len, norm, scale, sub, type Vec } from '../core/vec';
import { breakTile, edgeKeys, hasStation, parseKey, raftRadius, tileCenter } from './raft';
import { damagePlayer } from './players';
import type { GameState, Predator } from './types';

export function createPredator(): Predator {
  return { mode: 'absent', pos: { x: 0, y: -900 }, heading: 0, hp: CFG.predator.hp, timer: CFG.predator.firstDelay, orbit: 0, target: null, hurtT: 0 };
}

export function isNight(dayTime: number): boolean {
  return dayTime > 0.78 || dayTime < 0.12;
}

/** Position de la tête (le corps suit derrière dans la direction opposée au cap). */
export function predatorHead(pr: Predator): Vec {
  return pr.pos;
}

export function hurtPredator(s: GameState, dmg: number): void {
  const pr = s.predator;
  if (pr.mode === 'absent' || pr.mode === 'flee') return;
  pr.hp -= dmg;
  pr.hurtT = 0.35;
  s.events.push({ type: 'hit', pos: { ...pr.pos } });
  if (pr.hp <= 0) {
    pr.mode = 'flee';
    pr.timer = CFG.predator.fleeTime;
    pr.target = null;
    s.stats.repelled++;
    s.events.push({ type: 'predatorFlee' });
  } else if (pr.mode === 'bite') {
    // Touché pendant la morsure : il recule et recommence à tourner.
    pr.mode = 'circle';
    pr.timer = range(s.rng, 3, 6);
    pr.target = null;
  }
}

function targetPoint(s: GameState, pr: Predator): Vec | null {
  if (!pr.target) return null;
  if (pr.target === 'p0' || pr.target === 'p1') {
    const p = s.players[pr.target === 'p0' ? 0 : 1];
    return p.state === 'swim' ? p.pos : null;
  }
  if (!s.raft.tiles[pr.target]) return null;
  const [i, j] = parseKey(pr.target);
  const c = tileCenter(i, j);
  const out = norm(len(c) > 1 ? c : { x: 1, y: 0 });
  return add(c, scale(out, CFG.tile * 0.62));
}

function steer(pr: Predator, to: Vec, speed: number, dt: number): number {
  const d = sub(to, pr.pos);
  const want = Math.atan2(d.y, d.x);
  pr.heading += Math.max(-3 * dt, Math.min(3 * dt, angleDiff(pr.heading, want)));
  const l = len(d);
  const stepLen = Math.min(l, speed * dt);
  pr.pos = add(pr.pos, fromAngle(pr.heading, stepLen));
  return l;
}

function chooseTarget(s: GameState, pr: Predator): void {
  const swimmer = s.players.find((p) => p.state === 'swim');
  if (swimmer) {
    pr.target = swimmer.id === 0 ? 'p0' : 'p1';
    return;
  }
  const edges = edgeKeys(s.raft.tiles);
  pr.target = edges.length ? pick(s.rng, edges) : null;
}

export function updatePredator(s: GameState, dt: number): void {
  const pr = s.predator;
  pr.hurtT = Math.max(0, pr.hurtT - dt);
  if (s.mode !== 'sea') return;
  const night = isNight(s.dayTime);
  const R = raftRadius(s.raft.tiles) + 70;
  switch (pr.mode) {
    case 'absent': {
      pr.timer -= dt * (night ? 1.6 : 1) * (s.weather.kind === 'orage' ? 1.3 : 1);
      if (pr.timer <= 0) {
        pr.mode = 'approach';
        pr.hp = CFG.predator.hp;
        const a = range(s.rng, 0, Math.PI * 2);
        pr.pos = fromAngle(a, 820);
        pr.heading = a + Math.PI;
        pr.orbit = a;
        s.events.push({ type: 'predatorAppear' });
      }
      break;
    }
    case 'approach': {
      const goal = fromAngle(Math.atan2(pr.pos.y, pr.pos.x), R);
      if (steer(pr, goal, CFG.predator.speed * 1.2, dt) < 30) {
        pr.mode = 'circle';
        pr.orbit = Math.atan2(pr.pos.y, pr.pos.x);
        pr.timer = range(s.rng, CFG.predator.circleMin, CFG.predator.circleMax);
      }
      break;
    }
    case 'circle': {
      pr.orbit += (CFG.predator.speed / R) * dt;
      steer(pr, fromAngle(pr.orbit, R), CFG.predator.speed * 1.4, dt);
      pr.timer -= dt;
      if (s.players.some((p) => p.state === 'swim')) pr.timer -= dt * 2;
      if (pr.timer <= 0) {
        chooseTarget(s, pr);
        pr.mode = pr.target ? 'bite' : 'circle';
        pr.timer = range(s.rng, 4, 8);
      }
      break;
    }
    case 'bite': {
      const tp = targetPoint(s, pr);
      if (!tp) {
        pr.mode = 'circle';
        pr.timer = range(s.rng, 2, 5);
        pr.target = null;
        break;
      }
      const d = steer(pr, tp, CFG.predator.speed, dt);
      if (d < 26) {
        if (pr.target === 'p0' || pr.target === 'p1') {
          damagePlayer(s, s.players[pr.target === 'p0' ? 0 : 1], CFG.predator.swimmerDps * dt);
        } else if (pr.target) {
          const t = s.raft.tiles[pr.target]!;
          const lantern = hasStation(s.raft.tiles, 'lanterne') && night ? 0.5 : 1;
          t.hp -= CFG.predator.biteDps * lantern * dt;
          if (t.hp <= 0) {
            breakTile(s, pr.target);
            pr.target = null;
            pr.mode = 'circle';
            pr.timer = range(s.rng, 5, 9);
          }
        }
      }
      break;
    }
    case 'flee': {
      const away = norm(len(pr.pos) > 1 ? pr.pos : { x: 1, y: 0 });
      steer(pr, add(pr.pos, scale(away, 200)), CFG.predator.speed * 2, dt);
      pr.timer -= dt;
      if (pr.timer <= 0 || len(pr.pos) > 1100) {
        pr.mode = 'absent';
        pr.timer = range(s.rng, CFG.predator.respawnMin, CFG.predator.respawnMax);
        pr.pos = { x: 0, y: -2000 };
      }
      break;
    }
  }
}

/** Distance entre un point et la tête du prédateur (Infinity s'il est absent). */
export function predatorDistance(s: GameState, p: Vec): number {
  const pr = s.predator;
  if (pr.mode === 'absent' || pr.mode === 'flee') return Infinity;
  return dist(pr.pos, p);
}
