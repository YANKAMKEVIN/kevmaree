import { describe, expect, it } from 'vitest';
import { runBot } from '../../src/ai/autoplay';
import { CFG } from '../../src/config';
import { createRng, next, type RngState } from '../../src/core/rng';
import { deserialize, serialize } from '../../src/save/save';
import { idleIntent, type Intent } from '../../src/sim/intent';
import { step } from '../../src/sim/step';
import { ITEM_IDS, type GameState } from '../../src/sim/types';
import { createGame } from '../../src/sim/world';

/** Intention aléatoire mais reproductible : un joueur qui écrase les touches au hasard. */
function monkey(r: RngState): Intent {
  const it = idleIntent();
  it.move = { x: next(r) * 2 - 1, y: next(r) * 2 - 1 };
  it.action = next(r) < 0.08;
  it.hook = next(r) < 0.3;
  it.consume = next(r) < 0.02;
  it.build = next(r) < 0.02;
  if (next(r) < 0.5) {
    const a = next(r) * Math.PI * 2;
    it.aim = { x: Math.cos(a), y: Math.sin(a) };
  }
  return it;
}

/** Cherche le premier nombre non fini dans l'état (NaN, Infinity), avec son chemin. */
function findNonFinite(v: unknown, path = 's'): string | null {
  if (typeof v === 'number') return Number.isFinite(v) ? null : path;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const r = findNonFinite(v[i], `${path}[${i}]`);
      if (r) return r;
    }
    return null;
  }
  if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (k === 'events') continue;
      const r = findNonFinite(x, `${path}.${k}`);
      if (r) return r;
    }
  }
  return null;
}

function checkInvariants(s: GameState): void {
  expect(findNonFinite(s)).toBeNull();
  for (const k of ITEM_IDS) expect(s.inv[k], k).toBeGreaterThanOrEqual(0);
  for (const p of s.players) {
    expect(p.hunger).toBeGreaterThanOrEqual(0);
    expect(p.hunger).toBeLessThanOrEqual(CFG.player.maxStat);
    expect(p.thirst).toBeGreaterThanOrEqual(0);
    expect(p.thirst).toBeLessThanOrEqual(CFG.player.maxStat);
    expect(p.health).toBeLessThanOrEqual(CFG.player.maxStat);
  }
  expect(s.dayTime).toBeGreaterThanOrEqual(0);
  expect(s.dayTime).toBeLessThan(1);
  expect(Object.keys(s.raft.tiles).length).toBeGreaterThan(0);
}

describe('invariants de la simulation', () => {
  for (const seed of [1, 5, 13]) {
    it(`deux joueurs qui tapent au hasard ne cassent rien (graine ${seed})`, () => {
      const s = createGame(seed, true);
      const r = createRng(seed * 31 + 7);
      for (let i = 0; i < 60 * 240; i++) {
        step(s, [monkey(r), monkey(r)]);
        if (i % 600 === 0) checkInvariants(s);
      }
      checkInvariants(s);
    });
  }

  it('la partie entière est déterministe pour une graine donnée', () => {
    const a = runBot(7, { maxMinutes: 6 }).state;
    const b = runBot(7, { maxMinutes: 6 }).state;
    expect(serialize(b, 0)).toBe(serialize(a, 0));
  });

  it('sauvegarder au milieu ne change pas la suite de la partie', () => {
    const a = runBot(2, { maxMinutes: 4 }).state;
    const b = deserialize(serialize(a));
    const ra = runBot(2, { maxMinutes: 3, state: a }).state;
    const rb = runBot(2, { maxMinutes: 3, state: b }).state;
    // Les mémoires d'IA repartent de zéro des deux côtés : seules les données de partie comptent.
    expect(serialize(rb, 0)).toBe(serialize(ra, 0));
  });

  it('un pas après la fin de partie ne change plus rien', () => {
    const s = runBot(1).state;
    expect(s.mode).toBe('won');
    const before = serialize(s, 0);
    for (let i = 0; i < 120; i++) step(s, [monkey(createRng(i)), idleIntent()]);
    expect(serialize(s, 0)).toBe(before);
  });

  it('le cycle jour/nuit fait avancer les journées', () => {
    const s = createGame(3, true);
    s.predator.timer = 1e9;
    const idle: [Intent, Intent] = [idleIntent(), idleIntent()];
    const steps = Math.round(CFG.day.length * 60);
    for (let i = 0; i < steps; i++) {
      step(s, idle);
      s.players.forEach((p) => ((p.hunger = 100), (p.thirst = 100)));
    }
    expect(s.day).toBe(2);
    expect(s.dayTime).toBeCloseTo(CFG.day.startAt, 2);
  });

  it('deux naufragés qui ne font rien finissent par perdre', () => {
    const s = createGame(4, true);
    const idle: [Intent, Intent] = [idleIntent(), idleIntent()];
    for (let i = 0; i < 60 * 60 * 30 && s.mode === 'sea'; i++) step(s, idle);
    expect(s.mode).toBe('lost');
    expect(s.loseReason).toMatch(/^lose\./);
    expect(s.events.some((e) => e.type === 'lose')).toBe(true);
  });
});
