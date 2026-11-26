import { describe, expect, it } from 'vitest';
import { CFG } from '../../src/config';
import { hurtPredator, isNight, updatePredator } from '../../src/sim/predator';
import { newStation } from '../../src/sim/raft';
import { game, run, stepOnce } from './helpers';

function spawn(s: ReturnType<typeof game>) {
  s.predator.timer = 0;
  s.weather.duration = 1e9;
  s.debrisT = 1e9;
}

describe('le Rôdeur', () => {
  it('apparaît puis tourne autour du radeau', () => {
    const s = game();
    spawn(s);
    updatePredator(s, CFG.step);
    expect(s.predator.mode).toBe('approach');
    run(s, 12);
    expect(['circle', 'bite']).toContain(s.predator.mode);
  });
  it('finit par mordre une case du bord', () => {
    const s = game();
    spawn(s);
    run(s, 40);
    const damaged = Object.values(s.raft.tiles).some((t) => t.hp < 100) || Object.keys(s.raft.tiles).length < 9;
    expect(damaged).toBe(true);
  });
  it('trois coups le font fuir', () => {
    const s = game();
    spawn(s);
    run(s, 1);
    for (let i = 0; i < 3; i++) hurtPredator(s, CFG.attack.damage);
    expect(s.predator.mode).toBe('flee');
    expect(s.stats.repelled).toBe(1);
    run(s, CFG.predator.fleeTime + 1);
    expect(s.predator.mode).toBe('absent');
  });
  it('un coup pendant la morsure l’interrompt', () => {
    const s = game();
    spawn(s);
    run(s, 1);
    s.predator.mode = 'bite';
    s.predator.target = '1,0';
    hurtPredator(s, 10);
    expect(s.predator.mode).toBe('circle');
  });
  it('vise un nageur en priorité', () => {
    const s = game();
    spawn(s);
    run(s, 1);
    s.players[0].state = 'swim';
    s.players[0].pos = { x: 300, y: 0 };
    s.predator.mode = 'circle';
    s.predator.timer = 0;
    stepOnce(s);
    expect(s.predator.target).toBe('p0');
  });
  it('mord un nageur', () => {
    const s = game();
    spawn(s);
    const p = s.players[0];
    p.state = 'swim';
    p.pos = { x: 400, y: 0 };
    s.predator.mode = 'bite';
    s.predator.target = 'p0';
    s.predator.pos = { x: 410, y: 0 };
    run(s, 1);
    expect(p.health).toBeLessThan(100);
  });
  it('attaque à la main à portée', () => {
    const s = game();
    spawn(s);
    run(s, 1);
    s.predator.mode = 'circle';
    s.predator.pos = { x: s.players[0].pos.x + 40, y: s.players[0].pos.y };
    s.predator.timer = 100;
    stepOnce(s, { action: true });
    expect(s.predator.hp).toBeLessThan(CFG.predator.hp);
  });
  it('la nuit est reconnue', () => {
    expect(isNight(0.9)).toBe(true);
    expect(isNight(0.05)).toBe(true);
    expect(isNight(0.5)).toBe(false);
  });
  it('une lanterne ralentit les morsures la nuit', () => {
    const bite = (lantern: boolean) => {
      const s = game();
      s.dayTime = 0.9;
      if (lantern) s.raft.tiles['0,0']!.station = newStation('lanterne');
      s.predator.mode = 'bite';
      s.predator.target = '1,0';
      s.predator.pos = { x: 104, y: 0 };
      s.predator.timer = 100;
      for (let i = 0; i < 60; i++) updatePredator(s, CFG.step);
      return 100 - s.raft.tiles['1,0']!.hp;
    };
    expect(bite(true)).toBeLessThan(bite(false));
  });
});
