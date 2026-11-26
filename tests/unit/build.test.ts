import { describe, expect, it } from 'vitest';
import { buildTarget, contextAction } from '../../src/sim/actions';
import { RECIPES } from '../../src/sim/items';
import { hasStation, key, raftCount } from '../../src/sim/raft';
import { game, stepOnce } from './helpers';

const idx = (id: string) => RECIPES.findIndex((r) => r.id === id);

describe('construction', () => {
  it('la touche construire fait défiler les recettes puis referme', () => {
    const s = game();
    const p = s.players[0];
    for (let i = 0; i < RECIPES.length; i++) {
      stepOnce(s, { build: true });
      expect(p.buildSel).toBe(i);
    }
    stepOnce(s, { build: true });
    expect(p.buildSel).toBeNull();
  });
  it('consommer referme le menu sans manger', () => {
    const s = game();
    stepOnce(s, { build: true });
    stepOnce(s, { consume: true });
    expect(s.players[0].buildSel).toBeNull();
    expect(s.inv.eau).toBe(1);
  });
  it('pose un plancher devant soi', () => {
    const s = game();
    const p = s.players[0];
    p.pos = { x: 64, y: 0 };
    p.facing = { x: 1, y: 0 };
    p.buildSel = idx('plancher');
    stepOnce(s, { aim: { x: 1, y: 0 } });
    expect(p.hint).toBe('build.place');
    stepOnce(s, { action: true, aim: { x: 1, y: 0 } });
    expect(raftCount(s.raft.tiles)).toBe(10);
    expect(s.raft.tiles[key(2, 0)]).toBeDefined();
    expect(s.inv.bois).toBe(0);
    expect(p.buildSel).toBe(idx('plancher'));
  });
  it('refuse sans ressources', () => {
    const s = game();
    s.inv.bois = 0;
    const p = s.players[0];
    p.pos = { x: 64, y: 0 };
    p.buildSel = idx('plancher');
    stepOnce(s, { aim: { x: 1, y: 0 } });
    expect(p.hint).toBe('build.noRes');
  });
  it('refuse une case invalide', () => {
    const s = game();
    const p = s.players[0];
    p.pos = { x: 0, y: 0 };
    p.facing = { x: 1, y: 0 };
    p.buildSel = idx('plancher');
    stepOnce(s, { aim: { x: 1, y: 0 } });
    expect(p.hint).toBe('build.invalid');
  });
  it('pose une station sur sa case et referme le menu', () => {
    const s = game();
    s.inv.bois = 10;
    s.inv.fibre = 10;
    const p = s.players[0];
    p.pos = { x: 0, y: 0 };
    p.buildSel = idx('collecteur');
    stepOnce(s, { action: true });
    expect(hasStation(s.raft.tiles, 'collecteur')).toBe(true);
    expect(p.buildSel).toBeNull();
    expect(s.stats.built).toBe(1);
  });
  it('une seule voile', () => {
    const s = game();
    s.inv.bois = 30;
    s.inv.fibre = 30;
    s.inv.ferraille = 5;
    const p = s.players[0];
    p.pos = { x: 0, y: 0 };
    p.buildSel = idx('voile');
    stepOnce(s, { action: true });
    p.pos = { x: 64, y: 0 };
    p.buildSel = idx('voile');
    stepOnce(s);
    expect(p.hint).toBe('build.unique');
  });
  it('buildTarget est nul hors du menu', () => {
    const s = game();
    expect(buildTarget(s, s.players[0])).toBeNull();
  });
  it('réparer une case abîmée coûte du bois', () => {
    const s = game();
    const p = s.players[0];
    s.raft.tiles['0,0']!.hp = 40;
    p.pos = { x: 0, y: 0 };
    const ctx = contextAction(s, p);
    expect(ctx?.hint).toBe('repair');
    ctx!.run!();
    expect(s.raft.tiles['0,0']!.hp).toBe(100);
    expect(s.inv.bois).toBe(1);
  });
});
