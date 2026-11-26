import { CFG } from '../config';
import { createRng, hashString, int, next, range, type RngState } from '../core/rng';
import { dist, type Vec } from '../core/vec';
import type { Ground, IslandKind, IslandScene, NodeKind, ResourceNode } from './types';

const T = CFG.tile;

export function groundAt(sc: IslandScene, p: Vec): Ground {
  const i = Math.floor(p.x / T);
  const j = Math.floor(p.y / T);
  if (i < 0 || j < 0 || i >= sc.w || j >= sc.h) return 0;
  return sc.ground[j * sc.w + i]!;
}

export const NODE_RADIUS: Record<NodeKind, number> = {
  palmier: 16,
  rocher: 24,
  buisson: 14,
  coffre: 16,
  mare: 0,
};

export function isWalkableIsland(sc: IslandScene, p: Vec): boolean {
  return groundAt(sc, p) !== 0;
}

export function resolveNodeCollisions(sc: IslandScene, pos: Vec, r: number): void {
  for (const n of sc.nodes) {
    const nr = NODE_RADIUS[n.kind];
    if (nr === 0 || (n.kind === 'coffre' && n.uses <= 0)) continue;
    const d = dist(pos, n.pos);
    const min = nr + r;
    if (d < min && d > 1e-6) {
      const push = (min - d) / d;
      pos.x += (pos.x - n.pos.x) * push;
      pos.y += (pos.y - n.pos.y) * push;
    }
  }
}

function shapeNoise(rng: RngState): (a: number) => number {
  const k = [range(rng, 0, 6.28), range(rng, 0, 6.28), range(rng, 0, 6.28)];
  const amp = [range(rng, 0.06, 0.12), range(rng, 0.04, 0.08), range(rng, 0.02, 0.05)];
  return (a) => 1 + amp[0]! * Math.sin(a * 2 + k[0]!) + amp[1]! * Math.sin(a * 3 + k[1]!) + amp[2]! * Math.sin(a * 5 + k[2]!);
}

const INTERIOR: Record<IslandKind, Ground> = { palmes: 2, recifs: 1, braise: 3, phare: 3 };

/** Génère la carte d'une île de façon déterministe à partir de la graine de partie. */
export function generateIsland(kind: IslandKind, seed: number): IslandScene {
  const rng = createRng(seed ^ hashString(kind));
  const w = CFG.island.width;
  const h = CFG.island.height;
  const cx = w / 2;
  const cy = h / 2 - 0.5;
  const scale = kind === 'phare' ? 0.72 : 1;
  const rx = (w / 2 - 3) * scale;
  const ry = (h / 2 - 2.5) * scale;
  const noise = shapeNoise(rng);
  const ground: Ground[] = new Array(w * h).fill(0);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const dx = (i + 0.5 - cx) / rx;
      const dy = (j + 0.5 - cy) / ry;
      const r = Math.hypot(dx, dy) / noise(Math.atan2(dy, dx));
      let g: Ground = 0;
      if (r < 1) g = r > 0.74 ? 1 : INTERIOR[kind];
      if (g === 3 && kind === 'braise' && r < 0.62 && next(rng) < 0.07) g = 4;
      ground[j * w + i] = g;
    }
  }
  // Ponton : bande de sable garantie au sud jusqu'à l'eau.
  const di = Math.floor(cx);
  let dockJ = h - 1;
  for (let j = Math.floor(cy); j < h; j++) {
    if (ground[j * w + di] === 0) {
      dockJ = j;
      break;
    }
    if (ground[j * w + di] === 4) ground[j * w + di] = 3;
  }
  const dock: Vec = { x: (di + 0.5) * T, y: (dockJ - 0.5) * T };

  const altar: Vec = { x: cx * T, y: (cy - ry * 0.45) * T };
  const plates: [Vec, Vec] = [
    { x: altar.x - 120, y: altar.y + 70 },
    { x: altar.x + 120, y: altar.y + 70 },
  ];
  // Autel et dalles toujours sur un sol sûr.
  for (const p of [altar, ...plates]) {
    for (let dj = -1; dj <= 1; dj++)
      for (let dii = -1; dii <= 1; dii++) {
        const i = Math.floor(p.x / T) + dii;
        const j = Math.floor(p.y / T) + dj;
        if (i >= 0 && j >= 0 && i < w && j < h && ground[j * w + i] !== 0)
          ground[j * w + i] = INTERIOR[kind] === 1 ? 1 : INTERIOR[kind] === 2 ? 2 : 3;
      }
  }

  const sc: IslandScene = { islandId: kind, w, h, ground, nodes: [], plates, altar, dock, plateT: 0, offered: false, solved: false };
  const counts: Record<IslandKind, Partial<Record<NodeKind, number>>> = {
    palmes: { palmier: int(rng, 8, 10), rocher: 3, buisson: int(rng, 4, 5), coffre: 1 },
    recifs: { palmier: int(rng, 3, 4), rocher: 4, buisson: 2, coffre: 2, mare: 3 },
    braise: { palmier: 3, rocher: int(rng, 6, 7), buisson: 2, coffre: 2 },
    phare: { rocher: 3, buisson: 2 },
  };
  let id = 1;
  const avoid = [altar, ...plates, dock];
  for (const [nk, n] of Object.entries(counts[kind]) as [NodeKind, number][]) {
    let placed = 0;
    for (let tries = 0; placed < n && tries < 400; tries++) {
      const p = { x: range(rng, 1, w - 1) * T, y: range(rng, 1, h - 1) * T };
      const g = groundAt(sc, p);
      if (g === 0 || g === 4) continue;
      if (nk === 'palmier' && kind === 'palmes' && g !== 2 && next(rng) < 0.6) continue;
      if (avoid.some((a) => dist(a, p) < 130)) continue;
      if (sc.nodes.some((o) => dist(o.pos, p) < 90)) continue;
      // Rester à distance de l'eau pour que tout soit accessible.
      const ok = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].every(([ox, oy]) => groundAt(sc, { x: p.x + ox! * 60, y: p.y + oy! * 60 }) !== 0);
      if (!ok) continue;
      const node: ResourceNode = { id: id++, kind: nk, pos: p, uses: nodeUses(nk), cd: 0 };
      sc.nodes.push(node);
      placed++;
    }
  }
  return sc;
}

export function nodeUses(k: NodeKind): number {
  switch (k) {
    case 'palmier':
      return 3;
    case 'rocher':
      return 3;
    case 'buisson':
      return 2;
    case 'coffre':
      return 1;
    case 'mare':
      return 4;
  }
}
