import { CFG } from '../config';
import { STATION_KINDS, type StationKind, type Tile } from '../sim/types';

/**
 * Index du radeau pour le rendu : coordonnées des cases, bords exposés, stations et rayon,
 * recalculés seulement quand le radeau change (case posée ou arrachée, dégâts par paliers de 20 PV,
 * station construite). Chaque image ne fait que relire ces tableaux : avant, l'écume, les stations,
 * l'éclairage de nuit, le sillage et le cache du radeau découpaient les clés « i,j » et recréaient
 * tableaux et chaînes à chaque image.
 *
 * Les cases sont gardées par leur clé (pas par objet) : une nouvelle partie au radeau identique
 * relit bien ses propres cases.
 */

const N4: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Empreinte du radeau sans allocation : clés, palier de dégâts et station de chaque case (FNV-1a 32 bits). */
export function raftSignature(tiles: Record<string, Tile>): number {
  let h = 2166136261;
  let n = 0;
  for (const k in tiles) {
    const t = tiles[k]!;
    for (let c = 0; c < k.length; c++) h = Math.imul(h ^ k.charCodeAt(c), 16777619);
    h = Math.imul(h ^ (Math.ceil(t.hp / 20) + 1000), 16777619);
    h = Math.imul(h ^ (t.station ? STATION_KINDS.indexOf(t.station.kind) + 2000 : 1999), 16777619);
    n++;
  }
  return (Math.imul(h ^ n, 16777619) >>> 0) + 1;
}

export class RaftIndex {
  /** Empreinte du radeau indexé (0 : rien d'indexé). */
  signature = 0;
  /** Nombre de cases, et pour chacune (dans l'ordre des clés) : clé, i, j. */
  count = 0;
  keys: string[] = [];
  ii = new Int32Array(64);
  jj = new Int32Array(64);
  /** Bornes des cases. */
  minI = 0;
  minJ = 0;
  maxI = 0;
  maxJ = 0;
  /** Bords exposés à l'écume : case (i, j) et côté (di, dj), dans l'ordre des clés puis droite, gauche, bas, haut. */
  edgeCount = 0;
  edges = new Int32Array(256);
  /** Rayon englobant en px du monde (comme `raftRadius`). */
  radius = 0;
  /** Indices (dans `keys`) des cases portant une station, par type. */
  private readonly byKind = new Map<StationKind, number[]>();
  /** Indices des cases portant une station, toutes sortes confondues. */
  stations: number[] = [];

  constructor() {
    for (const kind of STATION_KINDS) this.byKind.set(kind, []);
  }

  /** Met l'index à jour si le radeau a changé ; renvoie vrai dans ce cas. */
  sync(tiles: Record<string, Tile>): boolean {
    const sig = raftSignature(tiles);
    if (sig === this.signature) return false;
    this.signature = sig;
    this.rebuild(tiles);
    return true;
  }

  /** Cases portant une station de ce type (indices dans `keys`). */
  withStation(kind: StationKind): readonly number[] {
    return this.byKind.get(kind)!;
  }

  private rebuild(tiles: Record<string, Tile>): void {
    const keys = Object.keys(tiles);
    const n = keys.length;
    this.keys = keys;
    this.count = n;
    if (this.ii.length < n) {
      this.ii = new Int32Array(n * 2);
      this.jj = new Int32Array(n * 2);
    }
    if (this.edges.length < n * 16) this.edges = new Int32Array(n * 32);
    for (const list of this.byKind.values()) list.length = 0;
    this.stations = [];
    let r = 0;
    this.minI = this.minJ = Infinity;
    this.maxI = this.maxJ = -Infinity;
    for (let x = 0; x < n; x++) {
      const k = keys[x]!;
      const comma = k.indexOf(',');
      const i = Number(k.slice(0, comma));
      const j = Number(k.slice(comma + 1));
      this.ii[x] = i;
      this.jj[x] = j;
      this.minI = Math.min(this.minI, i);
      this.minJ = Math.min(this.minJ, j);
      this.maxI = Math.max(this.maxI, i);
      this.maxJ = Math.max(this.maxJ, j);
      r = Math.max(r, Math.hypot(i, j));
      const st = tiles[k]!.station;
      if (st) {
        this.byKind.get(st.kind)!.push(x);
        this.stations.push(x);
      }
    }
    if (n === 0) this.minI = this.minJ = this.maxI = this.maxJ = 0;
    this.radius = (r + 0.8) * CFG.tile;
    let e = 0;
    for (let x = 0; x < n; x++) {
      const i = this.ii[x]!;
      const j = this.jj[x]!;
      for (const [di, dj] of N4) {
        if (tiles[`${i + di},${j + dj}`]) continue;
        this.edges[e++] = i;
        this.edges[e++] = j;
        this.edges[e++] = di;
        this.edges[e++] = dj;
      }
    }
    this.edgeCount = e / 4;
  }
}
