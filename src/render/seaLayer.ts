import { CFG } from '../config';
import { isEdge, key, parseKey, tileCenter } from '../sim/raft';
import { buildTarget } from '../sim/actions';
import { RECIPES } from '../sim/items';
import type { Debris, GameState, Station, Tile } from '../sim/types';
import type { AssetName } from './assets';
import type { RenderKit } from './context';
import { PAL } from './palette';

const T = CFG.tile;

const DEBRIS_ICON: Record<string, AssetName> = {
  bois: 'ico_bois',
  fibre: 'ico_fibre',
  ferraille: 'ico_ferraille',
  coco: 'ico_coco',
  coffre: 'ico_coffre',
  baril: 'ico_eau',
};

export const STATION_SPRITE: Record<string, AssetName> = {
  collecteur: 'st_collecteur',
  brasero: 'st_brasero',
  voile: 'st_voile',
  filet: 'st_filet',
  lanterne: 'st_lanterne',
};

export interface View {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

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

function drawStationFallback(g: CanvasRenderingContext2D, st: Station): void {
  const colors: Record<string, string> = { collecteur: PAL.lagoon, brasero: '#6B6B6B', voile: PAL.foam, filet: '#C9B48A', lanterne: PAL.gold };
  g.fillStyle = colors[st.kind] ?? '#fff';
  g.beginPath();
  g.roundRect(-20, -20, 40, 40, 8);
  g.fill();
}

export function drawStations(k: RenderKit, s: GameState, time: number): void {
  const g = k.g;
  for (const kk of Object.keys(s.raft.tiles)) {
    const st = s.raft.tiles[kk]!.station;
    if (!st) continue;
    const [i, j] = parseKey(kk);
    const c = tileCenter(i, j);
    g.save();
    g.translate(c.x, c.y);
    const img = k.img(STATION_SPRITE[st.kind]!);
    const size = st.kind === 'voile' ? 116 : 70;
    if (st.kind === 'voile') {
      g.rotate(s.weather.windDir + Math.PI / 2 + Math.sin(time * 1.3) * 0.04);
      const puff = 1 + s.weather.wind * 0.06 + Math.sin(time * 2.1) * 0.015;
      g.scale(puff, puff);
    }
    if (img) g.drawImage(img, -size / 2, -size / 2, size, size);
    else drawStationFallback(g, st);
    g.restore();
    // Indicateurs
    if (st.kind === 'brasero' && (st.cooking > 0 || st.ready > 0)) {
      if (Math.random() < 0.25) k.particles.spawn({ x: c.x + (Math.random() - 0.5) * 14, y: c.y - 6, vy: -30 - Math.random() * 30, vx: (Math.random() - 0.5) * 10, color: Math.random() < 0.5 ? PAL.gold : PAL.coral, size: 2.5, max: 0.8 });
      if (st.cooking > 0) ring(g, c.x, c.y - 30, st.timer / CFG.stations.cookTime, PAL.coral);
    }
    const ready = st.kind === 'filet' ? st.caught.length : st.kind === 'lanterne' || st.kind === 'voile' ? 0 : st.ready;
    if (ready > 0) badge(g, c.x + 22, c.y - 24, ready, time);
    if (st.kind === 'collecteur' && st.ready < CFG.stations.collectorMax) {
      const rain = s.weather.kind === 'pluie' || s.weather.kind === 'orage';
      ring(g, c.x, c.y - 30, st.timer / CFG.stations.collectorEvery, rain ? PAL.lagoon : 'rgba(46,196,182,0.6)');
    }
  }
}

function ring(g: CanvasRenderingContext2D, x: number, y: number, k: number, color: string): void {
  g.save();
  g.lineWidth = 4;
  g.strokeStyle = 'rgba(16,40,58,0.45)';
  g.beginPath();
  g.arc(x, y, 8, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = color;
  g.beginPath();
  g.arc(x, y, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, k));
  g.stroke();
  g.restore();
}

function badge(g: CanvasRenderingContext2D, x: number, y: number, n: number, time: number): void {
  const s = 1 + Math.sin(time * 5) * 0.08;
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = PAL.gold;
  g.beginPath();
  g.arc(0, 0, 10, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = PAL.ink;
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = PAL.ink;
  g.font = '900 12px "Nunito Variable", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), 0, 1);
  g.restore();
}

export function drawDebris(k: RenderKit, d: Debris, time: number): void {
  const g = k.g;
  const bob = Math.sin(d.bob) * 2;
  const size = d.kind === 'coffre' ? 50 : d.kind === 'baril' ? 40 : 36;
  g.save();
  g.translate(d.pos.x, d.pos.y);
  g.strokeStyle = 'rgba(253,246,227,0.45)';
  g.lineWidth = 1.6;
  const rr = size * 0.55 + Math.sin(time * 2 + d.id) * 2;
  g.beginPath();
  g.ellipse(0, 6, rr, rr * 0.45, 0, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = 'rgba(7,37,54,0.25)';
  g.beginPath();
  g.ellipse(2, 8, size * 0.42, size * 0.2, 0, 0, Math.PI * 2);
  g.fill();
  g.translate(0, bob);
  g.rotate(Math.sin(d.bob * 0.7) * 0.15);
  if (d.kind === 'baril') {
    g.fillStyle = '#8C5A3A';
    g.beginPath();
    g.ellipse(0, 0, 16, 12, 0.3, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#3F3F46';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(0, 0, 16, 12, 0.3, -0.8, 0.8);
    g.stroke();
    g.beginPath();
    g.ellipse(0, 0, 16, 12, 0.3, Math.PI - 0.8, Math.PI + 0.8);
    g.stroke();
  } else {
    const img = k.img(DEBRIS_ICON[d.kind]!);
    if (img) g.drawImage(img, -size / 2, -size / 2, size, size);
    else {
      g.fillStyle = d.kind === 'coffre' ? '#7A4E2D' : PAL.wood;
      g.fillRect(-size / 3, -size / 4, (size * 2) / 3, size / 2);
    }
  }
  g.restore();
  if (d.kind === 'coffre' && d.hookedBy.length === 0) {
    g.save();
    g.globalAlpha = 0.5 + Math.sin(time * 4) * 0.3;
    g.strokeStyle = PAL.gold;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(d.pos.x, d.pos.y, 32, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }
}

/** Corps sinueux du Rôdeur à partir de l'historique de ses positions. */
export class PredatorTrail {
  private pts: { x: number; y: number }[] = [];

  update(x: number, y: number, reset: boolean): void {
    if (reset) this.pts = [];
    const last = this.pts[0];
    if (!last || Math.hypot(last.x - x, last.y - y) > 6) {
      this.pts.unshift({ x, y });
      if (this.pts.length > 22) this.pts.pop();
    }
  }

  draw(k: RenderKit, s: GameState, time: number): void {
    const pr = s.predator;
    if (pr.mode === 'absent' || this.pts.length < 2) return;
    const g = k.g;
    const surfaced = pr.mode === 'bite';
    g.save();
    g.globalAlpha = surfaced ? 0.95 : pr.mode === 'flee' ? 0.35 : 0.55;
    // Sillage
    if (Math.random() < 0.3) k.particles.ring(pr.pos.x, pr.pos.y, 18, 'rgba(253,246,227,0.5)', 1);
    const n = this.pts.length;
    for (let i = n - 1; i >= 0; i--) {
      const p = this.pts[i]!;
      const w = 18 * (1 - i / n) + 4;
      const wob = Math.sin(time * 6 - i * 0.6) * 2;
      g.fillStyle = surfaced ? (i % 3 === 0 ? '#16324A' : '#1E4460') : '#0A2638';
      g.beginPath();
      g.arc(p.x + wob, p.y, w, 0, Math.PI * 2);
      g.fill();
      if (surfaced && i % 4 === 2) {
        g.fillStyle = '#2B6A8A';
        g.beginPath();
        g.ellipse(p.x + wob, p.y, w * 0.5, w * 0.2, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Tête
    g.translate(pr.pos.x, pr.pos.y);
    g.rotate(pr.heading);
    g.fillStyle = pr.hurtT > 0 ? PAL.coral : surfaced ? '#1E4460' : '#0A2638';
    g.beginPath();
    g.ellipse(6, 0, 26, 17, 0, 0, Math.PI * 2);
    g.fill();
    if (surfaced || pr.mode === 'circle') {
      g.fillStyle = PAL.gold;
      g.shadowColor = PAL.gold;
      g.shadowBlur = 8;
      g.beginPath();
      g.arc(16, -8, 3.2, 0, Math.PI * 2);
      g.arc(16, 8, 3.2, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
    }
    g.restore();
  }
}

/** Fantôme de construction : vert si possible, rouge sinon. */
export function drawBuildGhosts(k: RenderKit, s: GameState, time: number): void {
  const g = k.g;
  for (const p of s.players) {
    const bt = buildTarget(s, p);
    if (!bt) continue;
    const c = tileCenter(bt.i, bt.j);
    const ok = bt.valid && bt.affordable;
    g.save();
    g.globalAlpha = 0.55 + Math.sin(time * 5) * 0.15;
    g.fillStyle = ok ? 'rgba(46,196,182,0.35)' : 'rgba(255,107,74,0.3)';
    g.strokeStyle = ok ? PAL.lagoon : PAL.coral;
    g.lineWidth = 3;
    g.setLineDash([8, 6]);
    g.beginPath();
    g.roundRect(c.x - T / 2 + 3, c.y - T / 2 + 3, T - 6, T - 6, 8);
    g.fill();
    g.stroke();
    g.setLineDash([]);
    const r = RECIPES[p.buildSel!]!;
    if (r.place === 'here') {
      const img = k.img(STATION_SPRITE[r.id]!);
      if (img) g.drawImage(img, c.x - 30, c.y - 30, 60, 60);
    }
    g.restore();
  }
}
