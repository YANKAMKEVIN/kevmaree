import { CFG } from '../config';
import type { Vec } from '../core/vec';
import type { GameState, Station, StationKind, Tile } from './types';

export const key = (i: number, j: number): string => `${i},${j}`;

export function parseKey(k: string): [number, number] {
  const [a, b] = k.split(',');
  return [Number(a), Number(b)];
}

export function tileCoord(p: Vec): [number, number] {
  return [Math.round(p.x / CFG.tile), Math.round(p.y / CFG.tile)];
}

export function tileCenter(i: number, j: number): Vec {
  return { x: i * CFG.tile, y: j * CFG.tile };
}

export function tileAt(tiles: Record<string, Tile>, p: Vec): Tile | null {
  const [i, j] = tileCoord(p);
  return tiles[key(i, j)] ?? null;
}

export function tileKeyAt(p: Vec): string {
  const [i, j] = tileCoord(p);
  return key(i, j);
}

export function createRaft(): Record<string, Tile> {
  const tiles: Record<string, Tile> = {};
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) tiles[key(i, j)] = { hp: CFG.tileHp, station: null };
  return tiles;
}

const N4: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function isEdge(tiles: Record<string, Tile>, k: string): boolean {
  const [i, j] = parseKey(k);
  return N4.some(([di, dj]) => !tiles[key(i + di, j + dj)]);
}

export function edgeKeys(tiles: Record<string, Tile>): string[] {
  return Object.keys(tiles).filter((k) => isEdge(tiles, k));
}

/** Peut-on poser une nouvelle case en (i, j) ? */
export function canPlaceTile(tiles: Record<string, Tile>, i: number, j: number): boolean {
  if (tiles[key(i, j)]) return false;
  if (Math.abs(i) > CFG.raftMaxHalf || Math.abs(j) > CFG.raftMaxHalf) return false;
  return N4.some(([di, dj]) => !!tiles[key(i + di, j + dj)]);
}

export function newStation(kind: StationKind): Station {
  return { kind, timer: 0, ready: 0, cooking: 0, caught: [] };
}

export function hasStation(tiles: Record<string, Tile>, kind: StationKind): boolean {
  return Object.values(tiles).some((t) => t.station?.kind === kind);
}

export function stationTiles(tiles: Record<string, Tile>, kind: StationKind): string[] {
  return Object.keys(tiles).filter((k) => tiles[k]!.station?.kind === kind);
}

/** Case cible devant un joueur (pour poser un plancher). */
export function frontTile(pos: Vec, facing: Vec): [number, number] {
  const ax = Math.abs(facing.x) >= Math.abs(facing.y);
  const [i, j] = tileCoord(pos);
  if (ax) return [i + (facing.x >= 0 ? 1 : -1), j];
  return [i, j + (facing.y >= 0 ? 1 : -1)];
}

/** Retire une case détruite ; les joueurs dessus tombent à l'eau (géré par players). */
export function breakTile(s: GameState, k: string): void {
  const [i, j] = parseKey(k);
  delete s.raft.tiles[k];
  s.events.push({ type: 'tileBroken', pos: tileCenter(i, j) });
}

/** Rayon englobant approximatif du radeau (pour placer prédateur et débris). */
export function raftRadius(tiles: Record<string, Tile>): number {
  let r = 0;
  for (const k of Object.keys(tiles)) {
    const [i, j] = parseKey(k);
    r = Math.max(r, Math.hypot(i, j));
  }
  return (r + 0.8) * CFG.tile;
}

export function raftCount(tiles: Record<string, Tile>): number {
  return Object.keys(tiles).length;
}
