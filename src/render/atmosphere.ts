import { isNight } from '../sim/predator';
import { stationTiles, parseKey, tileCenter } from '../sim/raft';
import type { GameState } from '../sim/types';
import { weatherAmount } from '../sim/weather';
import type { Quality } from './context';
import { mix, PAL } from './palette';

/** Lumière ambiante selon l'heure : 0 = plein jour, 1 = nuit noire. */
export function darkness(dayTime: number): number {
  // Aube vers 0.12-0.22, crépuscule vers 0.70-0.80.
  if (dayTime < 0.12) return 1;
  if (dayTime < 0.22) return 1 - (dayTime - 0.12) / 0.1;
  if (dayTime < 0.7) return 0;
  if (dayTime < 0.8) return (dayTime - 0.7) / 0.1;
  return 1;
}

/** Teinte chaude du lever et du coucher. */
export function goldenHour(dayTime: number): number {
  const d1 = Math.max(0, 1 - Math.abs(dayTime - 0.18) / 0.07);
  const d2 = Math.max(0, 1 - Math.abs(dayTime - 0.74) / 0.07);
  return Math.max(d1, d2);
}

interface Drop {
  x: number;
  y: number;
  z: number;
}

export class Atmosphere {
  private drops: Drop[] = [];
  private light = document.createElement('canvas');

  constructor() {
    for (let i = 0; i < 260; i++) this.drops.push({ x: 0, y: 0, z: 1 });
    this.scatter();
  }

  /** Redistribue les gouttes de pluie (sans allocation), à partir de Math.random. */
  scatter(): void {
    for (const d of this.drops) {
      d.x = Math.random();
      d.y = Math.random();
      d.z = 0.5 + Math.random() * 0.5;
    }
  }

  /** Voile coloré (heure dorée, assombrissement d'orage). */
  tint(g: CanvasRenderingContext2D, s: GameState, w: number, h: number): void {
    const gold = goldenHour(s.dayTime);
    if (gold > 0) {
      g.fillStyle = `rgba(255,140,80,${gold * 0.18})`;
      g.fillRect(0, 0, w, h);
    }
    const storm = weatherAmount(s.weather, 'orage');
    const rain = weatherAmount(s.weather, 'pluie');
    const grey = storm * 0.32 + rain * 0.14;
    if (grey > 0) {
      g.fillStyle = `rgba(20,32,48,${grey})`;
      g.fillRect(0, 0, w, h);
    }
  }

  /** Nuit : obscurité percée de halos (lanternes, brasero, joueurs). */
  night(g: CanvasRenderingContext2D, s: GameState, w: number, h: number, toScreen: (x: number, y: number) => [number, number], zoom: number, q: Quality): void {
    const dk = darkness(s.dayTime);
    if (dk <= 0.01) return;
    const scale = q === 'high' ? 0.5 : 0.25;
    const lw = Math.ceil(w * scale);
    const lh = Math.ceil(h * scale);
    if (this.light.width !== lw || this.light.height !== lh) {
      this.light.width = lw;
      this.light.height = lh;
    }
    const lg = this.light.getContext('2d')!;
    lg.globalCompositeOperation = 'source-over';
    lg.clearRect(0, 0, lw, lh);
    // Sur une île, pas de lanterne : une nuit de pleine lune, plus claire qu'en mer.
    const depth = s.mode === 'sea' ? 0.72 : 0.5;
    lg.fillStyle = `rgba(10,26,51,${dk * depth})`;
    lg.fillRect(0, 0, lw, lh);
    lg.globalCompositeOperation = 'destination-out';
    const hole = (x: number, y: number, r: number, a: number) => {
      const [sx, sy] = toScreen(x, y);
      const rr = r * zoom * scale;
      const grad = lg.createRadialGradient(sx * scale, sy * scale, 0, sx * scale, sy * scale, rr);
      grad.addColorStop(0, `rgba(0,0,0,${a})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = grad;
      lg.fillRect(sx * scale - rr, sy * scale - rr, rr * 2, rr * 2);
    };
    const warm: [number, number, number][] = [];
    if (s.mode === 'sea') {
      for (const k of stationTiles(s.raft.tiles, 'lanterne')) {
        const c = tileCenter(...parseKey(k));
        hole(c.x, c.y, 260, 1);
        warm.push([c.x, c.y, 200]);
      }
      for (const k of stationTiles(s.raft.tiles, 'brasero')) {
        const c = tileCenter(...parseKey(k));
        hole(c.x, c.y, 150, 0.85);
        warm.push([c.x, c.y, 110]);
      }
    }
    if (s.mode === 'island' && s.scene?.solved) hole(s.scene.altar.x, s.scene.altar.y, 260, 1);
    if (s.mode === 'island' && s.scene && !s.scene.solved) hole(s.scene.altar.x, s.scene.altar.y, 140, 0.6);
    const torch = s.mode === 'sea' ? 90 : 150;
    for (const p of s.players) hole(p.pos.x, p.pos.y, torch, 0.6);
    lg.globalCompositeOperation = 'source-over';
    g.drawImage(this.light, 0, 0, w, h);
    // Halo chaud additif
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const [x, y, r] of warm) {
      const [sx, sy] = toScreen(x, y);
      const rr = r * zoom;
      const grad = g.createRadialGradient(sx, sy, 0, sx, sy, rr);
      grad.addColorStop(0, `rgba(255,170,80,${0.22 * dk})`);
      grad.addColorStop(1, 'rgba(255,170,80,0)');
      g.fillStyle = grad;
      g.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
    }
    g.restore();
  }

  rain(g: CanvasRenderingContext2D, s: GameState, w: number, h: number, dt: number, q: Quality): void {
    const amount = weatherAmount(s.weather, 'pluie') * 0.7 + weatherAmount(s.weather, 'orage');
    if (amount < 0.02) return;
    const n = Math.floor(this.drops.length * amount * (q === 'high' ? 1 : 0.4));
    const wx = Math.cos(s.weather.windDir) * s.weather.wind;
    g.save();
    g.strokeStyle = 'rgba(220,235,245,0.45)';
    g.lineWidth = 1.2;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const d = this.drops[i]!;
      d.y += dt * (1.6 + d.z) * 0.9;
      d.x += dt * wx * 0.3 * d.z;
      if (d.y > 1) {
        d.y -= 1;
        d.x = Math.random();
      }
      if (d.x > 1) d.x -= 1;
      if (d.x < 0) d.x += 1;
      const x = d.x * w;
      const y = d.y * h;
      g.moveTo(x, y);
      g.lineTo(x - wx * 14 * d.z, y - 16 * d.z);
    }
    g.stroke();
    g.restore();
  }

  fog(g: CanvasRenderingContext2D, s: GameState, w: number, h: number, time: number): void {
    const f = weatherAmount(s.weather, 'brume');
    if (f < 0.02) return;
    const grad = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.18, w / 2, h / 2, Math.max(w, h) * 0.7);
    grad.addColorStop(0, `rgba(230,238,240,${f * 0.15})`);
    grad.addColorStop(1, `rgba(230,238,240,${f * 0.85})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.save();
    g.globalAlpha = f * 0.25;
    g.fillStyle = '#EEF3F3';
    for (let i = 0; i < 6; i++) {
      const x = ((time * 12 + i * 260) % (w + 400)) - 200;
      const y = (i * 137) % h;
      g.beginPath();
      g.ellipse(x, y, 220, 60, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  flash(g: CanvasRenderingContext2D, s: GameState, w: number, h: number): void {
    if (s.weather.flash <= 0) return;
    g.fillStyle = `rgba(240,248,255,${s.weather.flash * 0.55})`;
    g.fillRect(0, 0, w, h);
  }

  /** Couleur de fond de l'océan selon l'heure. */
  baseColor(s: GameState): string {
    const dk = darkness(s.dayTime);
    return mix('#1B8A97', PAL.night, dk * 0.8);
  }

  isNight(s: GameState): boolean {
    return isNight(s.dayTime);
  }
}
