import { describe, expect, it } from 'vitest';
import { runBot } from '../../src/ai/autoplay';
import { createRng, int } from '../../src/core/rng';
import { RaftIndex, raftSignature } from '../../src/render/raftIndex';
import { edgeKeys, key, newStation, parseKey, raftRadius, stationTiles } from '../../src/sim/raft';
import { STATION_KINDS, type Tile } from '../../src/sim/types';
import { createGame } from '../../src/sim/world';

/** Radeau au hasard : cases trouées, dégâts variés, quelques stations. */
function randomRaft(seed: number): Record<string, Tile> {
  const rng = createRng(seed);
  const tiles: Record<string, Tile> = {};
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++) {
      if (int(rng, 0, 2) === 0) continue;
      const st = int(rng, 0, 4) === 0 ? newStation(STATION_KINDS[int(rng, 0, STATION_KINDS.length - 1)]!) : null;
      tiles[key(i, j)] = { hp: int(rng, 1, 100), station: st };
    }
  return tiles;
}

/** Ce que l'index dit des bords, au format de `edgeKeys` (clés des cases ayant au moins un côté exposé). */
function indexedEdgeKeys(idx: RaftIndex): string[] {
  const out = new Set<string>();
  for (let n = 0; n < idx.edgeCount; n++) out.add(key(idx.edges[n * 4]!, idx.edges[n * 4 + 1]!));
  return [...out];
}

describe('index du radeau (rendu)', () => {
  it('donne les mêmes cases, bords, stations et rayon que la simulation, sur 40 radeaux au hasard', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const tiles = randomRaft(seed);
      const idx = new RaftIndex();
      expect(idx.sync(tiles)).toBe(true);
      expect(idx.keys).toEqual(Object.keys(tiles));
      for (let n = 0; n < idx.count; n++) expect([idx.ii[n], idx.jj[n]]).toEqual(parseKey(idx.keys[n]!));
      expect(indexedEdgeKeys(idx).sort()).toEqual(edgeKeys(tiles).sort());
      // Chaque côté indexé est bien exposé, et chaque côté exposé est indexé une fois.
      let sides = 0;
      for (const k of Object.keys(tiles)) {
        const [i, j] = parseKey(k);
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (!tiles[key(i + di, j + dj)]) sides++;
      }
      expect(idx.edgeCount).toBe(sides);
      for (const kind of STATION_KINDS) expect(idx.withStation(kind).map((n) => idx.keys[n])).toEqual(stationTiles(tiles, kind));
      expect(idx.stations.map((n) => idx.keys[n])).toEqual(Object.keys(tiles).filter((k) => tiles[k]!.station));
      expect(idx.radius).toBeCloseTo(raftRadius(tiles), 9);
      const is = idx.keys.map((k) => parseKey(k)[0]);
      const js = idx.keys.map((k) => parseKey(k)[1]);
      expect([idx.minI, idx.maxI, idx.minJ, idx.maxJ]).toEqual([Math.min(...is), Math.max(...is), Math.min(...js), Math.max(...js)]);
    }
  });

  it('ne se recalcule que si le radeau change : case, palier de dégâts de 20 PV, station', () => {
    const s = createGame(3, false);
    const tiles = s.raft.tiles;
    const idx = new RaftIndex();
    expect(idx.sync(tiles)).toBe(true);
    const keys = idx.keys;
    expect(idx.sync(tiles)).toBe(false);
    expect(idx.keys).toBe(keys); // rien de recréé
    tiles['0,0']!.hp -= 5; // même palier (100 → 95)
    expect(idx.sync(tiles)).toBe(false);
    tiles['0,0']!.hp = 75; // palier suivant
    expect(idx.sync(tiles)).toBe(true);
    tiles['1,1']!.station = newStation('lanterne');
    expect(idx.sync(tiles)).toBe(true);
    expect(idx.withStation('lanterne').map((n) => idx.keys[n])).toEqual(['1,1']);
    tiles['1,1']!.station = newStation('brasero'); // autre station au même endroit
    expect(idx.sync(tiles)).toBe(true);
    expect(idx.withStation('lanterne')).toEqual([]);
    tiles['2,0'] = { hp: 100, station: null };
    expect(idx.sync(tiles)).toBe(true);
    expect(idx.count).toBe(10);
    delete tiles['-1,-1'];
    expect(idx.sync(tiles)).toBe(true);
    expect(idx.keys).not.toContain('-1,-1');
  });

  it('une nouvelle partie au radeau identique relit ses propres cases (pas les objets de l’ancienne)', () => {
    const a = createGame(1, false);
    const b = createGame(2, false);
    const idx = new RaftIndex();
    idx.sync(a.raft.tiles);
    expect(idx.sync(b.raft.tiles)).toBe(false); // même radeau de départ
    // Les stations se relisent par clé dans les cases de la partie en cours.
    expect(b.raft.tiles[idx.keys[0]!]).toBe(b.raft.tiles[Object.keys(b.raft.tiles)[0]!]);
  });

  it('suit le radeau d’une vraie partie jouée par les IA sans jamais diverger de la simulation', () => {
    const idx = new RaftIndex();
    let checks = 0;
    let rebuilds = 0;
    let frames = 0;
    runBot(2, {
      maxMinutes: 25,
      stopWhen: (s) => {
        frames++;
        if (idx.sync(s.raft.tiles)) rebuilds++;
        if (frames % 30 === 0) {
          checks++;
          expect(idx.signature).toBe(raftSignature(s.raft.tiles));
          expect(idx.keys).toEqual(Object.keys(s.raft.tiles));
          expect(indexedEdgeKeys(idx).sort()).toEqual(edgeKeys(s.raft.tiles).sort());
          expect(idx.radius).toBeCloseTo(raftRadius(s.raft.tiles), 9);
          for (const kind of STATION_KINDS) expect(idx.withStation(kind).map((n) => idx.keys[n])).toEqual(stationTiles(s.raft.tiles, kind));
        }
        return false;
      },
    });
    expect(checks).toBeGreaterThan(500);
    // Le radeau change (constructions, dégâts) mais l'index est réutilisé l'immense majorité du temps.
    expect(rebuilds).toBeGreaterThan(5);
    expect(rebuilds / frames).toBeLessThan(0.05);
  });
});
