import { describe, expect, it } from 'vitest';
import { breakTile, canPlaceTile, createRaft, edgeKeys, frontTile, isEdge, key, raftCount, raftRadius, tileAt, tileCoord } from '../../src/sim/raft';
import { game } from './helpers';

describe('radeau', () => {
  it('démarre en 3x3', () => {
    const t = createRaft();
    expect(raftCount(t)).toBe(9);
    expect(edgeKeys(t)).toHaveLength(8);
    expect(isEdge(t, key(0, 0))).toBe(false);
  });
  it('coordonnées de case arrondies au centre', () => {
    expect(tileCoord({ x: 31, y: -31 })).toEqual([0, -0]);
    expect(tileCoord({ x: 33, y: 0 })).toEqual([1, 0]);
  });
  it('pose de case seulement adjacente et libre', () => {
    const t = createRaft();
    expect(canPlaceTile(t, 2, 0)).toBe(true);
    expect(canPlaceTile(t, 1, 0)).toBe(false);
    expect(canPlaceTile(t, 3, 0)).toBe(false);
    expect(canPlaceTile(t, 2, 2)).toBe(false);
  });
  it('limite la taille du radeau', () => {
    const t = createRaft();
    for (let i = 2; i <= 4; i++) t[key(i, 0)] = { hp: 100, station: null };
    expect(canPlaceTile(t, 5, 0)).toBe(false);
  });
  it('frontTile suit l’axe dominant', () => {
    expect(frontTile({ x: 0, y: 0 }, { x: 1, y: 0.2 })).toEqual([1, 0]);
    expect(frontTile({ x: 0, y: 0 }, { x: 0.1, y: -1 })).toEqual([0, -1]);
  });
  it('casser une case émet un événement', () => {
    const s = game();
    breakTile(s, key(1, 1));
    expect(s.raft.tiles[key(1, 1)]).toBeUndefined();
    expect(s.events.some((e) => e.type === 'tileBroken')).toBe(true);
    expect(tileAt(s.raft.tiles, { x: 64, y: 64 })).toBeNull();
  });
  it('rayon englobant croît avec le radeau', () => {
    const t = createRaft();
    const r1 = raftRadius(t);
    t[key(2, 0)] = { hp: 100, station: null };
    expect(raftRadius(t)).toBeGreaterThan(r1);
  });
});
