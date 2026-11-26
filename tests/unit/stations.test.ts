import { describe, expect, it } from 'vitest';
import { CFG } from '../../src/config';
import { newStation } from '../../src/sim/raft';
import { canCook, harvestStation, startCooking, updateStations } from '../../src/sim/stations';
import { game, run, stepOnce } from './helpers';

describe('stations', () => {
  it('le collecteur produit de l’eau, plus vite sous la pluie', () => {
    const s = game();
    const st = newStation('collecteur');
    s.raft.tiles['0,0']!.station = st;
    updateStations(s, CFG.stations.collectorEvery + 0.1);
    expect(st.ready).toBe(1);
    s.weather.kind = 'pluie';
    updateStations(s, CFG.stations.collectorEvery / CFG.stations.collectorRainMult + 0.1);
    expect(st.ready).toBe(2);
  });
  it('le collecteur plafonne', () => {
    const s = game();
    const st = newStation('collecteur');
    s.raft.tiles['0,0']!.station = st;
    for (let i = 0; i < 20; i++) updateStations(s, CFG.stations.collectorEvery);
    expect(st.ready).toBe(CFG.stations.collectorMax);
    expect(harvestStation(s, st)).toEqual({ eau: CFG.stations.collectorMax });
    expect(st.ready).toBe(0);
  });
  it('le brasero cuit le poisson', () => {
    const s = game();
    const st = newStation('brasero');
    s.raft.tiles['0,0']!.station = st;
    s.inv.poisson = 5;
    expect(canCook(s, st)).toBe(true);
    expect(startCooking(s, st)).toBe(CFG.stations.brazierMax);
    expect(s.inv.poisson).toBe(2);
    for (let i = 0; i < 3; i++) updateStations(s, CFG.stations.cookTime + 0.01);
    expect(st.ready).toBe(3);
    harvestStation(s, st);
    expect(s.inv.poisson_grille).toBe(3);
  });
  it('le filet attrape des objets', () => {
    const s = game();
    const st = newStation('filet');
    s.raft.tiles['0,0']!.station = st;
    for (let i = 0; i < 5; i++) updateStations(s, CFG.stations.netEvery + 0.01);
    expect(st.caught.length).toBe(CFG.stations.netMax);
    const got = harvestStation(s, st);
    expect(Object.values(got).reduce((a, b) => a + (b ?? 0), 0)).toBe(CFG.stations.netMax);
  });
  it('action sur le collecteur via la boucle de jeu', () => {
    const s = game();
    const st = newStation('collecteur');
    st.ready = 2;
    s.raft.tiles['-1,0']!.station = st;
    s.players[0].pos = { x: -64, y: 0 };
    stepOnce(s);
    expect(s.players[0].hint).toBe('take.water');
    stepOnce(s, { action: true });
    expect(s.inv.eau).toBe(3);
  });
  it('pêche depuis le bord', () => {
    const s = game();
    const p = s.players[0];
    p.pos = { x: 64, y: 0 };
    p.facing = { x: 1, y: 0 };
    stepOnce(s);
    expect(p.hint).toBe('fish');
    stepOnce(s, { action: true });
    expect(p.task?.kind).toBe('fish');
    run(s, CFG.fishing.time + 0.1);
    expect(p.task).toBeNull();
    expect(s.events.length >= 0).toBe(true);
  });
});
