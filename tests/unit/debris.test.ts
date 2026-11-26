import { describe, expect, it } from 'vitest';
import { CFG } from '../../src/config';
import { collectDebris, debrisLoot, nearestDebris, relativeFlow, spawnDebris, updateDebris } from '../../src/sim/debris';
import { createGame } from '../../src/sim/world';
import { game } from './helpers';

describe('débris', () => {
  it('apparaissent régulièrement et restent plafonnés', () => {
    const s = game();
    for (let i = 0; i < 60 * 120; i++) updateDebris(s, CFG.step);
    expect(s.debris.length).toBeGreaterThan(0);
    expect(s.debris.length).toBeLessThanOrEqual(CFG.debris.max);
  });
  it('apparaissent en amont du courant', () => {
    const s = game();
    const d = spawnDebris(s);
    const flow = relativeFlow(s);
    expect(d.pos.x * flow.x + d.pos.y * flow.y).toBeLessThan(0);
  });
  it('disparaissent au loin', () => {
    const s = game();
    s.debrisT = 1e9;
    spawnDebris(s, 'bois', { x: CFG.debris.despawnDist + 10, y: 0 });
    updateDebris(s, CFG.step);
    expect(s.debris).toHaveLength(0);
  });
  it('le butin dépend du type', () => {
    const s = game();
    expect(debrisLoot(s, 'ferraille')).toEqual({ ferraille: 1 });
    expect(debrisLoot(s, 'coco')).toEqual({ coco: 1 });
    const chest = debrisLoot(s, 'coffre');
    expect((chest.bois ?? 0) + (chest.ferraille ?? 0)).toBeGreaterThanOrEqual(3);
  });
  it('ramasser ajoute à l’inventaire et retire le débris', () => {
    const s = game();
    const d = spawnDebris(s, 'ferraille', { x: 10, y: 0 });
    collectDebris(s, d, 0);
    expect(s.inv.ferraille).toBe(1);
    expect(s.debris).toHaveLength(0);
  });
  it('nearestDebris respecte la distance max', () => {
    const s = game();
    spawnDebris(s, 'bois', { x: 100, y: 0 });
    expect(nearestDebris(s, { x: 0, y: 0 }, 50)).toBeNull();
    expect(nearestDebris(s, { x: 0, y: 0 }, 150)).not.toBeNull();
  });
  it('le courant relatif tient compte de la vitesse du radeau', () => {
    const s = game();
    const f0 = relativeFlow(s);
    s.raft.vel = { x: 50, y: 0 };
    expect(relativeFlow(s).x).toBeCloseTo(f0.x - 50);
  });
});

describe('débris au départ', () => {
  it('une nouvelle partie commence avec des débris déjà en route, hors du radeau', () => {
    const s = createGame(5, false);
    expect(s.debris).toHaveLength(CFG.debris.seed);
    for (const d of s.debris) {
      const r = Math.hypot(d.pos.x, d.pos.y);
      expect(r).toBeGreaterThan(150);
      expect(r).toBeLessThan(CFG.debris.spawnDist);
    }
  });
});
