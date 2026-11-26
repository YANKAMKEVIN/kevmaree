import { describe, expect, it } from 'vitest';
import { CFG } from '../../src/config';
import { contextAction } from '../../src/sim/actions';
import { createRng } from '../../src/core/rng';
import { createIslands, dockableIsland, islandById, ISLAND_ORDER, setTarget, updateDiscovery, updateSailing } from '../../src/sim/islands';
import { generateIsland, groundAt, isWalkableIsland } from '../../src/sim/islandScene';
import { OFFERINGS } from '../../src/sim/items';
import { newStation } from '../../src/sim/raft';
import { dockAt, solveAltar, undock } from '../../src/sim/scenes';
import { game, run, stepOnce } from './helpers';

describe('îles et navigation', () => {
  it('crée quatre îles espacées, seule la première visible', () => {
    const isl = createIslands(createRng(4));
    expect(isl.map((i) => i.id)).toEqual(ISLAND_ORDER);
    expect(isl.filter((i) => i.discovered)).toHaveLength(1);
    for (let i = 1; i < isl.length; i++) expect(Math.hypot(isl[i]!.pos.x - isl[i - 1]!.pos.x, isl[i]!.pos.y - isl[i - 1]!.pos.y)).toBeGreaterThan(2500);
  });
  it('on ne peut viser qu’une île découverte', () => {
    const s = game();
    expect(setTarget(s, 'recifs')).toBe(false);
    expect(setTarget(s, 'palmes')).toBe(true);
    expect(setTarget(s, null)).toBe(true);
  });
  it('sans voile, le radeau dérive lentement', () => {
    const s = game();
    setTarget(s, 'palmes');
    for (let i = 0; i < 600; i++) updateSailing(s, CFG.step);
    expect(Math.hypot(s.raft.vel.x, s.raft.vel.y)).toBeLessThan(CFG.sail.driftSpeed * 2);
  });
  it('avec voile, le radeau file vers sa cible et s’arrête à l’arrivée', () => {
    const s = game();
    s.raft.tiles['0,0']!.station = newStation('voile');
    setTarget(s, 'palmes');
    const isl = islandById(s, 'palmes');
    const d0 = Math.hypot(isl.pos.x, isl.pos.y);
    for (let i = 0; i < 60 * 30; i++) updateSailing(s, CFG.step);
    const d1 = Math.hypot(isl.pos.x - s.raft.world.x, isl.pos.y - s.raft.world.y);
    expect(d1).toBeLessThan(d0 - 500);
    for (let i = 0; i < 60 * 400; i++) updateSailing(s, CFG.step);
    expect(dockableIsland(s)?.id).toBe('palmes');
    expect(Math.hypot(s.raft.vel.x, s.raft.vel.y)).toBeLessThan(5);
  });
  it('accoster, puis repartir', () => {
    const s = game();
    dockAt(s, 'palmes');
    expect(s.mode).toBe('island');
    expect(s.scene?.islandId).toBe('palmes');
    expect(islandById(s, 'palmes').visited).toBe(true);
    undock(s);
    expect(s.mode).toBe('sea');
    expect(s.scene).toBeNull();
  });
  it('l’action au mât propose la carte quand rien n’est à portée', () => {
    const s = game();
    s.raft.tiles['0,0']!.station = newStation('voile');
    s.players[0].pos = { x: 0, y: 0 };
    stepOnce(s);
    expect(s.players[0].hint).toBe('map');
    stepOnce(s, { action: true });
    expect(s.events.some((e) => e.type === 'openMap')).toBe(true);
  });
  it('l’action au mât accoste près d’une île', () => {
    const s = game();
    s.raft.tiles['0,0']!.station = newStation('voile');
    s.raft.world = { ...islandById(s, 'palmes').pos, y: islandById(s, 'palmes').pos.y + 300 };
    s.players[0].pos = { x: 0, y: 0 };
    stepOnce(s);
    expect(s.players[0].hint).toBe('dock');
    stepOnce(s, { action: true });
    expect(s.mode).toBe('island');
  });
  it('résoudre un autel donne un fragment et révèle l’île suivante', () => {
    const s = game();
    dockAt(s, 'palmes');
    solveAltar(s);
    expect(s.fragments).toEqual(['palmes']);
    updateDiscovery(s);
    expect(islandById(s, 'recifs').discovered).toBe(true);
    expect(islandById(s, 'braise').discovered).toBe(false);
  });
  it('le phare n’apparaît qu’avec trois fragments', () => {
    const s = game();
    for (const id of ['palmes', 'recifs', 'braise'] as const) {
      dockAt(s, id);
      solveAltar(s);
      undock(s);
    }
    expect(islandById(s, 'phare').discovered).toBe(true);
  });
  it('il faut l’offrande puis les deux dalles', () => {
    const s = game();
    dockAt(s, 'palmes');
    const sc = s.scene!;
    const [a, b] = s.players;
    a.pos = { ...sc.plates[0] };
    b.pos = { ...sc.plates[1] };
    run(s, CFG.island.plateHold + 0.5);
    expect(sc.solved).toBe(false);
    // Offrande
    Object.assign(s.inv, { coco: 5, fibre: 5 });
    a.pos = { x: sc.altar.x, y: sc.altar.y + 50 };
    stepOnce(s);
    expect(a.hint).toBe('altar.offer');
    stepOnce(s, { action: true });
    expect(sc.offered).toBe(true);
    expect(s.inv.coco).toBe(5 - (OFFERINGS.palmes.coco ?? 0));
    a.pos = { ...sc.plates[0] };
    run(s, CFG.island.plateHold + 0.2);
    expect(sc.solved).toBe(true);
    expect(s.fragments).toContain('palmes');
  });
  it('une seule personne sur une dalle ne suffit pas', () => {
    const s = game();
    dockAt(s, 'palmes');
    const sc = s.scene!;
    sc.offered = true;
    s.players[0].pos = { ...sc.plates[0] };
    run(s, 5);
    expect(sc.solved).toBe(false);
  });
  it('le phare sans fragments refuse', () => {
    const s = game();
    dockAt(s, 'phare');
    solveAltar(s);
    expect(s.mode).toBe('island');
    expect(s.events.some((e) => e.type === 'toast')).toBe(true);
  });
  it('le phare avec trois fragments gagne', () => {
    const s = game();
    s.fragments = ['palmes', 'recifs', 'braise'];
    dockAt(s, 'phare');
    solveAltar(s);
    expect(s.mode).toBe('won');
  });
  it('repartir exige l’équipier près du ponton', () => {
    const s = game();
    dockAt(s, 'palmes');
    const sc = s.scene!;
    s.players[1].pos = { x: sc.altar.x, y: sc.altar.y };
    s.players[0].pos = { ...sc.dock };
    expect(contextAction(s, s.players[0])?.hint).toBe('undock.wait');
    s.players[1].pos = { x: sc.dock.x + 40, y: sc.dock.y - 20 };
    expect(contextAction(s, s.players[0])?.hint).toBe('undock');
  });
});

describe('génération des îles', () => {
  for (const kind of ISLAND_ORDER) {
    it(`île ${kind} : autel, dalles et ponton praticables`, () => {
      const sc = generateIsland(kind, 1234);
      expect(isWalkableIsland(sc, sc.altar)).toBe(true);
      for (const p of sc.plates) expect(isWalkableIsland(sc, p)).toBe(true);
      expect(isWalkableIsland(sc, sc.dock)).toBe(true);
      for (const n of sc.nodes) {
        expect(groundAt(sc, n.pos)).not.toBe(0);
        expect(groundAt(sc, n.pos)).not.toBe(4);
      }
    });
  }
  it('est déterministe', () => {
    expect(generateIsland('braise', 99)).toEqual(generateIsland('braise', 99));
  });
  it('les ressources sont accessibles depuis le ponton (sol connexe)', () => {
    for (const kind of ISLAND_ORDER) {
      const sc = generateIsland(kind, 777);
      const T = CFG.tile;
      const seen = new Set<number>();
      const start = Math.floor(sc.dock.y / T) * sc.w + Math.floor(sc.dock.x / T);
      const q = [start];
      seen.add(start);
      while (q.length) {
        const c = q.pop()!;
        const ci = c % sc.w;
        const cj = Math.floor(c / sc.w);
        for (const [di, dj] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const ni = ci + di;
          const nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= sc.w || nj >= sc.h) continue;
          const k = nj * sc.w + ni;
          if (seen.has(k) || sc.ground[k] === 0) continue;
          seen.add(k);
          q.push(k);
        }
      }
      for (const p of [sc.altar, ...sc.plates, ...sc.nodes.map((n) => n.pos)]) {
        expect(seen.has(Math.floor(p.y / T) * sc.w + Math.floor(p.x / T))).toBe(true);
      }
    }
  });
});
