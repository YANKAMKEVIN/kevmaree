import { describe, expect, it } from 'vitest';
import { CFG } from '../../src/config';
import { spawnDebris } from '../../src/sim/debris';
import { game, run, stepOnce } from './helpers';

function calm(s: ReturnType<typeof game>) {
  s.weather.wind = 0;
  s.weather.duration = 1e9;
  s.debrisT = 1e9;
}

describe('grappin', () => {
  it('se charge en maintenant et part au relâchement', () => {
    const s = game();
    calm(s);
    run(s, 0.5, { hook: true });
    expect(s.players[0].hookCharge).toBeGreaterThan(0.3);
    stepOnce(s, { hook: false });
    expect(s.players[0].hook).not.toBeNull();
    expect(s.events.some((e) => e.type === 'hookThrow')).toBe(true);
  });
  it('accroche un débris et le ramène dans l’inventaire', () => {
    const s = game();
    calm(s);
    const p = s.players[0];
    p.facing = { x: -1, y: 0 };
    const d = spawnDebris(s, 'ferraille', { x: p.pos.x - 200, y: p.pos.y });
    d.vel = { x: 0, y: 0 };
    run(s, CFG.hook.chargeTime * 0.6, { hook: true, aim: { x: -1, y: 0 } });
    run(s, 3, { aim: { x: -1, y: 0 } });
    expect(s.inv.ferraille).toBeGreaterThanOrEqual(1);
    expect(s.stats.hooked).toBe(1);
  });
  it('revient bredouille au bout de sa portée', () => {
    const s = game();
    calm(s);
    run(s, 0.1, { hook: true });
    stepOnce(s);
    run(s, 3);
    expect(s.players[0].hook).toBeNull();
  });
  it('un coffre arrive plus vite à deux', () => {
    const timeFor = (duo: boolean) => {
      const s = game();
      calm(s);
      const [a, b] = s.players;
      a.pos = { x: 0, y: 0 };
      b.pos = { x: 0, y: 10 };
      const d = spawnDebris(s, 'coffre', { x: -250, y: 5 });
      d.vel = { x: 0, y: 0 };
      run(s, 0.6, { hook: true, aim: { x: -1, y: 0 } }, duo ? { hook: true, aim: { x: -1, y: 0 } } : {});
      let t = 0;
      while (s.debris.length && t < 30) {
        stepOnce(s, { aim: { x: -1, y: 0 } }, { aim: { x: -1, y: 0 } });
        t += CFG.step;
      }
      return t;
    };
    expect(timeFor(true)).toBeLessThan(timeFor(false));
  });
  it('pas de grappin en nageant', () => {
    const s = game();
    s.players[0].state = 'swim';
    s.players[0].pos = { x: 400, y: 0 };
    run(s, 0.5, { hook: true });
    expect(s.players[0].hookCharge).toBe(0);
  });
});
