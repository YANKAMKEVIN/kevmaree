import { isNight } from '../sim/predator';
import { CFG } from '../config';
import type { GameState } from '../sim/types';
import { weatherAmount } from '../sim/weather';
import type { Quality } from './context';
import { mix, PAL } from './palette';
import type { RaftIndex } from './raftIndex';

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

/** Nombre de gouttes de pluie (x, y, profondeur z rangés dans un seul tableau de nombres). */
const DROPS = 260;

export class Atmosphere {
  /** Gouttes : x, y, z à la suite. Un tableau typé, pas d'objets : rien n'est mis en boîte à chaque image. */
  private drops = new Float64Array(DROPS * 3);
  private light = document.createElement('canvas');

  constructor() {
    this.scatter();
  }

  /** Redistribue les gouttes de pluie (sans allocation), à partir de Math.random. */
  scatter(): void {
    const d = this.drops;
    for (let i = 0; i < d.length; i += 3) {
      d[i] = Math.random();
      d[i + 1] = Math.random();
      d[i + 2] = 0.5 + Math.random() * 0.5;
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

  /** Point du monde → écran, écrit dans un objet réutilisé (fourni par le moteur de rendu). */
  private screen: (x: number, y: number) => { x: number; y: number } = () => ({ x: 0, y: 0 });
  private lightScale = 0.5;
  private zoom = 1;

  /** Perce l'obscurité d'un halo (en coordonnées du monde). */
  private hole(lg: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
    const p = this.screen(x, y);
    const scale = this.lightScale;
    const rr = r * this.zoom * scale;
    const cx = p.x * scale;
    const cy = p.y * scale;
    const grad = lg.createRadialGradient(cx, cy, 0, cx, cy, rr);
    grad.addColorStop(0, a === 1 ? 'rgba(0,0,0,1)' : `rgba(0,0,0,${a})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    lg.fillStyle = grad;
    lg.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
  }

  /** Halo chaud additif autour d'une lanterne ou d'un brasero. */
  private warm(g: CanvasRenderingContext2D, x: number, y: number, r: number, inner: string): void {
    const p = this.screen(x, y);
    const rr = r * this.zoom;
    const grad = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr);
    grad.addColorStop(0, inner);
    grad.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = grad;
    g.fillRect(p.x - rr, p.y - rr, rr * 2, rr * 2);
  }

  /**
   * Nuit : obscurité percée de halos (lanternes, brasero, joueurs). Sans tableau ni fermeture
   * créés à chaque image : les stations viennent de l'index du radeau.
   */
  night(
    g: CanvasRenderingContext2D,
    s: GameState,
    w: number,
    h: number,
    screen: (x: number, y: number) => { x: number; y: number },
    zoom: number,
    q: Quality,
    raft: RaftIndex,
  ): void {
    const dk = darkness(s.dayTime);
    if (dk <= 0.01) return;
    const scale = q === 'high' ? 0.5 : 0.25;
    this.screen = screen;
    this.lightScale = scale;
    this.zoom = zoom;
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
    const T = CFG.tile;
    const lanterns = raft.withStation('lanterne');
    const braseros = raft.withStation('brasero');
    if (s.mode === 'sea') {
      for (const n of lanterns) this.hole(lg, raft.ii[n]! * T, raft.jj[n]! * T, 260, 1);
      for (const n of braseros) this.hole(lg, raft.ii[n]! * T, raft.jj[n]! * T, 150, 0.85);
    }
    if (s.mode === 'island' && s.scene?.solved) this.hole(lg, s.scene.altar.x, s.scene.altar.y, 260, 1);
    if (s.mode === 'island' && s.scene && !s.scene.solved) this.hole(lg, s.scene.altar.x, s.scene.altar.y, 140, 0.6);
    const torch = s.mode === 'sea' ? 90 : 150;
    for (const p of s.players) this.hole(lg, p.pos.x, p.pos.y, torch, 0.6);
    lg.globalCompositeOperation = 'source-over';
    g.drawImage(this.light, 0, 0, w, h);
    if (s.mode !== 'sea' || lanterns.length + braseros.length === 0) return;
    // Halo chaud additif
    g.save();
    g.globalCompositeOperation = 'lighter';
    const inner = `rgba(255,170,80,${0.22 * dk})`;
    for (const n of lanterns) this.warm(g, raft.ii[n]! * T, raft.jj[n]! * T, 200, inner);
    for (const n of braseros) this.warm(g, raft.ii[n]! * T, raft.jj[n]! * T, 110, inner);
    g.restore();
  }

  rain(g: CanvasRenderingContext2D, s: GameState, w: number, h: number, dt: number, q: Quality): void {
    const amount = weatherAmount(s.weather, 'pluie') * 0.7 + weatherAmount(s.weather, 'orage');
    if (amount < 0.02) return;
    const n = Math.floor(DROPS * amount * (q === 'high' ? 1 : 0.4));
    const wx = Math.cos(s.weather.windDir) * s.weather.wind;
    g.save();
    g.strokeStyle = 'rgba(220,235,245,0.45)';
    g.lineWidth = 1.2;
    g.beginPath();
    const d = this.drops;
    for (let i = 0; i < n * 3; i += 3) {
      const z = d[i + 2]!;
      let dx = d[i]! + dt * wx * 0.3 * z;
      let dy = d[i + 1]! + dt * (1.6 + z) * 0.9;
      if (dy > 1) {
        dy -= 1;
        dx = Math.random();
      }
      if (dx > 1) dx -= 1;
      if (dx < 0) dx += 1;
      d[i] = dx;
      d[i + 1] = dy;
      const x = dx * w;
      const y = dy * h;
      g.moveTo(x, y);
      g.lineTo(x - wx * 14 * z, y - 16 * z);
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
