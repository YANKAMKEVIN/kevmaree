import { CFG } from '../config';
import { isEdge, key, parseKey, tileCenter } from '../sim/raft';
import type { GameState, Tile } from '../sim/types';
import type { View } from './camera';
import type { RenderKit } from './context';

const T = CFG.tile;

export type { View } from './camera';

export function drawOcean(k: RenderKit, view: View, offX: number, offY: number, time: number): void {
  const g = k.g;
  g.save();
  const pat = k.pattern(g, 'tex_ocean', 512);
  g.translate(-offX % 512, -offY % 512);
  g.fillStyle = pat;
  g.fillRect(view.x0 - 1024 + (offX % 512), view.y0 - 1024 + (offY % 512), view.x1 - view.x0 + 2048, view.y1 - view.y0 + 2048);
  g.restore();
  if (k.quality === 'high') {
    // Seconde couche plus large qui glisse lentement : la mer respire.
    g.save();
    g.globalAlpha = 0.22;
    const pat2 = k.pattern(g, 'tex_ocean', 900);
    const ox = (-offX * 0.6 + time * 9) % 900;
    const oy = (-offY * 0.6 + time * 5) % 900;
    g.translate(ox, oy);
    g.fillStyle = pat2;
    g.fillRect(view.x0 - ox - 900, view.y0 - oy - 900, view.x1 - view.x0 + 1800, view.y1 - view.y0 + 1800);
    g.restore();
  }
  // Reflets scintillants
  g.save();
  g.strokeStyle = 'rgba(253,246,227,0.35)';
  g.lineWidth = 1.6;
  const cell = 140;
  const sx = Math.floor((view.x0 + offX) / cell);
  const sy = Math.floor((view.y0 + offY) / cell);
  for (let i = sx; i * cell < view.x1 + offX; i++) {
    for (let j = sy; j * cell < view.y1 + offY; j++) {
      const h = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
      const r = h - Math.floor(h);
      const phase = Math.sin(time * 1.6 + r * 40);
      if (phase < 0.55) continue;
      const x = i * cell + r * cell - offX;
      const y = j * cell + ((r * 7) % 1) * cell - offY;
      g.globalAlpha = (phase - 0.55) * 1.8;
      g.beginPath();
      g.moveTo(x - 6, y);
      g.quadraticCurveTo(x, y - 2.5, x + 6, y);
      g.stroke();
    }
  }
  g.restore();
}

function tileHash(tiles: Record<string, Tile>): string {
  return Object.keys(tiles)
    .sort()
    .map((k) => `${k}:${Math.ceil(tiles[k]!.hp / 20)}`)
    .join('|');
}

/** Le radeau est pré-rendu dans un canevas tant qu'il ne change pas. */
export class RaftCache {
  private canvas = document.createElement('canvas');
  private hash = '';
  private min = { i: 0, j: 0 };

  draw(k: RenderKit, s: GameState): void {
    const h = tileHash(s.raft.tiles);
    if (h !== this.hash) this.rebuild(k, s.raft.tiles, h);
    const g = k.g;
    g.drawImage(this.canvas, this.min.i * T - T / 2 - 16, this.min.j * T - T / 2 - 16);
  }

  private rebuild(k: RenderKit, tiles: Record<string, Tile>, h: string): void {
    this.hash = h;
    const keys = Object.keys(tiles).map(parseKey);
    const mi = Math.min(...keys.map((x) => x[0]));
    const mj = Math.min(...keys.map((x) => x[1]));
    const ma = Math.max(...keys.map((x) => x[0]));
    const mb = Math.max(...keys.map((x) => x[1]));
    this.min = { i: mi, j: mj };
    const c = this.canvas;
    c.width = (ma - mi + 1) * T + 32;
    c.height = (mb - mj + 1) * T + 32;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    const ox = -mi * T + T / 2 + 16;
    const oy = -mj * T + T / 2 + 16;
    // Ombre portée dans l'eau
    g.fillStyle = 'rgba(7,37,54,0.35)';
    for (const [i, j] of keys) g.fillRect(ox + i * T - T / 2 + 5, oy + j * T - T / 2 + 9, T, T);
    const pat = k.pattern(g, 'tex_bois', 128);
    for (const [i, j] of keys) {
      const t = tiles[key(i, j)]!;
      const x = ox + i * T - T / 2;
      const y = oy + j * T - T / 2;
      g.save();
      g.beginPath();
      g.roundRect(x + 1, y + 1, T - 2, T - 2, 5);
      g.clip();
      g.translate((i * 37) % 128, (j * 53) % 128);
      g.fillStyle = pat;
      g.fillRect(x - 128, y - 128, T + 256, T + 256);
      g.restore();
      // Biseau
      g.strokeStyle = 'rgba(40,25,15,0.55)';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(x + 1, y + 1, T - 2, T - 2, 5);
      g.stroke();
      g.strokeStyle = 'rgba(255,235,200,0.18)';
      g.beginPath();
      g.moveTo(x + 4, y + T - 4);
      g.lineTo(x + 4, y + 4);
      g.lineTo(x + T - 4, y + 4);
      g.stroke();
      // Liens de corde aux coins
      g.strokeStyle = '#D9C08F';
      g.lineWidth = 2.4;
      for (const [cx, cy] of [
        [x + 6, y + 6],
        [x + T - 6, y + 6],
        [x + 6, y + T - 6],
        [x + T - 6, y + T - 6],
      ] as const) {
        g.beginPath();
        g.moveTo(cx - 3, cy - 3);
        g.lineTo(cx + 3, cy + 3);
        g.moveTo(cx + 3, cy - 3);
        g.lineTo(cx - 3, cy + 3);
        g.stroke();
      }
      // Dégâts
      const dmg = 1 - t.hp / CFG.tileHp;
      if (dmg > 0.05) {
        g.fillStyle = `rgba(60,20,10,${dmg * 0.45})`;
        g.fillRect(x + 2, y + 2, T - 4, T - 4);
        g.strokeStyle = `rgba(30,12,6,${0.4 + dmg * 0.5})`;
        g.lineWidth = 1.6;
        g.beginPath();
        const n = Math.ceil(dmg * 4);
        for (let q = 0; q < n; q++) {
          const sx = x + 10 + ((q * 23 + i * 7) % (T - 20));
          const sy = y + 10 + ((q * 31 + j * 11) % (T - 20));
          g.moveTo(sx, sy);
          g.lineTo(sx + 8, sy + 5);
          g.lineTo(sx + 4, sy + 13);
        }
        g.stroke();
      }
    }
  }
}

/** Écume animée le long des bords exposés. */
export function drawFoam(k: RenderKit, s: GameState, time: number): void {
  const g = k.g;
  g.save();
  g.strokeStyle = 'rgba(253,246,227,0.65)';
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  for (const kk of Object.keys(s.raft.tiles)) {
    if (!isEdge(s.raft.tiles, kk)) continue;
    const [i, j] = parseKey(kk);
    const c = tileCenter(i, j);
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      if (s.raft.tiles[key(i + di, j + dj)]) continue;
      const w = Math.sin(time * 2.2 + i * 1.7 + j * 2.3) * 3;
      const px = c.x + di * (T / 2 + 5 + w * 0.4);
      const py = c.y + dj * (T / 2 + 5 + w * 0.4);
      g.beginPath();
      if (di !== 0) {
        g.moveTo(px, py - T / 2 + 4);
        g.quadraticCurveTo(px + di * (3 + w), py, px, py + T / 2 - 4);
      } else {
        g.moveTo(px - T / 2 + 4, py);
        g.quadraticCurveTo(px, py + dj * (3 + w), px + T / 2 - 4, py);
      }
      g.stroke();
    }
  }
  g.restore();
}

