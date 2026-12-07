import { CFG } from '../config';
import { lerp } from '../core/vec';
import type { GameState, Player } from '../sim/types';
import type { Assets } from './assets';
import { Atmosphere } from './atmosphere';
import { drawCharacter } from './characters';
import { Camera, onIsland, type View } from './camera';
import { RenderKit, type Quality } from './context';
import { drawIslandScene, IslandCache } from './islandLayer';
import { PAL } from './palette';
import { Particles } from './particles';
import { RaftIndex } from './raftIndex';
import { drawHints, drawPredatorPointer, type HintProvider } from './overlays';
import { drawFoam, drawOcean, RaftCache } from './seaLayer';
import { drawBuildGhosts, drawDebris, drawStations, PredatorTrail } from './seaProps';

export type { HintProvider } from './overlays';


export class Renderer {
  readonly g: CanvasRenderingContext2D;
  readonly particles = new Particles();
  readonly kit: RenderKit;
  private atmo = new Atmosphere();
  private raft = new RaftCache();
  /** Cases, bords et stations du radeau, recalculés seulement quand il change. */
  readonly raftIndex = new RaftIndex();
  private island = new IslandCache();
  private trail = new PredatorTrail();
  private walk = [0, 0];
  w = 0;
  h = 0;
  dpr = 1;
  readonly cam = new Camera();
  shake = 0;
  shakeEnabled = true;
  private time = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    assets: Assets,
  ) {
    this.g = canvas.getContext('2d', { alpha: false })!;
    this.kit = new RenderKit(this.g, assets, this.particles);
  }

  set quality(q: Quality) {
    this.kit.quality = q;
    this.particles.budget = q === 'high' ? 1 : 0.4;
    this.resize();
  }

  get quality(): Quality {
    return this.kit.quality;
  }

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    const max = this.kit.quality === 'high' ? 2 : 1;
    this.dpr = Math.min(max, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  /**
   * Bande d'écran (px CSS, de haut en bas) où l'action doit être cadrée : sur téléphone en portrait,
   * entre le HUD du haut et l'inventaire posé au-dessus des commandes tactiles. 0, 0 : tout l'écran.
   */
  private bandTop = 0;
  private bandBottom = 0;

  setPlayBand(top: number, bottom: number): void {
    const ok = Number.isFinite(top) && Number.isFinite(bottom) && bottom - top >= 80 && top >= 0 && bottom <= this.h;
    this.bandTop = ok ? top : 0;
    this.bandBottom = ok ? bottom : 0;
  }

  /** Ordonnée écran (px CSS) du point visé par la caméra. */
  get centerY(): number {
    return this.bandBottom > 0 ? (this.bandTop + this.bandBottom) / 2 : this.h / 2;
  }

  /** Hauteur de la bande cadrée (tout l'écran par défaut). */
  private get bandH(): number {
    return this.bandBottom > 0 ? this.bandBottom - this.bandTop : this.h;
  }

  toScreen = (x: number, y: number): [number, number] => [(x - this.cam.x) * this.cam.zoom + this.w / 2, (y - this.cam.y) * this.cam.zoom + this.centerY];

  private readonly pt = { x: 0, y: 0 };

  /** Comme `toScreen`, mais écrit dans un objet réutilisé (pas d'allocation par appel). */
  screenPoint = (x: number, y: number): { x: number; y: number } => {
    this.pt.x = (x - this.cam.x) * this.cam.zoom + this.w / 2;
    this.pt.y = (y - this.cam.y) * this.cam.zoom + this.centerY;
    return this.pt;
  };

  toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.w / 2) / this.cam.zoom + this.cam.x, y: (sy - this.centerY) / this.cam.zoom + this.cam.y };
  }

  render(s: GameState, dt: number, hints: HintProvider | null): void {
    this.time += dt;
    const t = this.time;
    const g = this.g;
    const idx = this.raftIndex;
    idx.sync(s.raft.tiles);
    this.cam.update(s, dt, this.w, this.bandH, idx.radius);
    this.particles.update(dt);
    for (const p of s.players) if (Math.hypot(p.vel.x, p.vel.y) > 15) this.walk[p.id]! += dt * 12;
    this.trail.update(s.predator.pos.x, s.predator.pos.y, s.predator.mode === 'absent');

    // Pas de fond uni : la mer (opaque) couvre déjà tout le canevas, au pixel près.
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    let sx = 0;
    let sy = 0;
    if (this.shake > 0 && this.shakeEnabled) {
      sx = (Math.random() - 0.5) * this.shake * 14;
      sy = (Math.random() - 0.5) * this.shake * 14;
    }
    this.shake = Math.max(0, this.shake - dt * 2.5);

    g.save();
    const cy = this.centerY;
    g.translate(this.w / 2 + sx, cy + sy);
    g.scale(this.cam.zoom, this.cam.zoom);
    g.translate(-this.cam.x, -this.cam.y);
    const view = this.cam.view(this.w, this.h);
    // Rectangle visible quand la caméra vise au-dessus du centre de l'écran (bande cadrée).
    const shift = (cy - this.h / 2) / this.cam.zoom;
    view.y0 -= shift;
    view.y1 -= shift;

    if (onIsland(s)) {
      drawOcean(this.kit, view, 0, t * 6, t);
      drawIslandScene(this.kit, s, this.island, t, () => this.drawActors(s, t));
    } else {
      drawOcean(this.kit, view, s.raft.world.x, s.raft.world.y, t);
      this.drawWake(s);
      for (const d of s.debris) drawDebris(this.kit, d, t);
      this.trail.draw(this.kit, s, t);
      // Le radeau tangue légèrement, plus fort par gros temps.
      g.save();
      const storm = s.weather.kind === 'orage' ? 2.5 : 1;
      g.rotate(Math.sin(t * 0.8) * 0.01 * storm);
      drawFoam(this.kit, idx, t);
      this.raft.draw(this.kit, s, idx);
      drawBuildGhosts(this.kit, s, t);
      drawStations(this.kit, s, idx, t);
      this.drawActors(s, t);
      g.restore();
    }
    this.particles.draw(g);
    this.drawWind(s, view, t);
    g.restore();

    this.atmo.tint(g, s, this.w, this.h);
    this.atmo.night(g, s, this.w, this.h, this.screenPoint, this.cam.zoom, this.kit.quality, idx);
    this.atmo.fog(g, s, this.w, this.h, t);
    this.atmo.rain(g, s, this.w, this.h, dt, this.kit.quality);
    this.atmo.flash(g, s, this.w, this.h);
    drawPredatorPointer(g, s, this.w, this.h, this.toScreen, t);
    if (hints) drawHints(g, s, hints, this.toScreen, this.cam.zoom, t);
  }

  private drawActors(s: GameState, t: number): void {
    const g = this.g;
    for (const p of s.players) this.drawHook(p, s);
    // Le plus haut à l'écran est dessiné en premier (sans trier ni allouer de tableau).
    const [a, b] = s.players;
    const first = a.pos.y <= b.pos.y ? a : b;
    const second = first === a ? b : a;
    drawCharacter(g, first, t, this.walk[first.id]!);
    drawCharacter(g, second, t, this.walk[second.id]!);
  }

  private drawHook(p: Player, s: GameState): void {
    const g = this.g;
    if (p.hookCharge > 0) {
      const k = p.hookCharge / CFG.hook.chargeTime;
      const range = lerp(CFG.hook.minRange, CFG.hook.maxRange, k);
      g.save();
      g.strokeStyle = p.id === 0 ? 'rgba(255,107,74,0.8)' : 'rgba(46,196,182,0.9)';
      g.lineWidth = 3;
      g.setLineDash([10, 9]);
      g.lineDashOffset = -this.time * 40;
      g.beginPath();
      g.moveTo(p.pos.x, p.pos.y);
      g.lineTo(p.pos.x + p.facing.x * range, p.pos.y + p.facing.y * range);
      g.stroke();
      g.setLineDash([]);
      g.beginPath();
      g.arc(p.pos.x + p.facing.x * range, p.pos.y + p.facing.y * range, 10, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    const h = p.hook;
    if (!h) return;
    const mx = (p.pos.x + h.pos.x) / 2;
    const my = (p.pos.y + h.pos.y) / 2 + 18;
    g.save();
    g.strokeStyle = '#E8D3A2';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(p.pos.x, p.pos.y);
    g.quadraticCurveTo(mx, my, h.pos.x, h.pos.y);
    g.stroke();
    g.translate(h.pos.x, h.pos.y);
    g.rotate(Math.atan2(h.dir.y, h.dir.x));
    g.fillStyle = '#B9C3C9';
    g.strokeStyle = '#3B4A55';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(9, 0);
    g.lineTo(-5, -7);
    g.lineTo(-2, 0);
    g.lineTo(-5, 7);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
    void s;
  }

  private drawWake(s: GameState): void {
    const v = Math.hypot(s.raft.vel.x, s.raft.vel.y);
    if (v < 12) return;
    if (Math.random() < Math.min(0.9, v / 60)) {
      const R = this.raftIndex.radius;
      const bx = (-s.raft.vel.x / v) * R * 0.8 + (Math.random() - 0.5) * R;
      const by = (-s.raft.vel.y / v) * R * 0.8 + (Math.random() - 0.5) * R;
      this.particles.spawn({ x: bx, y: by, vx: -s.raft.vel.x * 0.8, vy: -s.raft.vel.y * 0.8, kind: 1, size: 14, color: 'rgba(253,246,227,0.6)', max: 1.4 });
    }
  }

  private drawWind(s: GameState, view: View, t: number): void {
    const w = s.weather.wind;
    if (w < 0.4) return;
    const g = this.g;
    const dx = Math.cos(s.weather.windDir);
    const dy = Math.sin(s.weather.windDir);
    g.save();
    g.strokeStyle = `rgba(253,246,227,${(w - 0.35) * 0.5})`;
    g.lineWidth = 1.4;
    g.lineCap = 'round';
    const n = this.kit.quality === 'high' ? 14 : 6;
    for (let i = 0; i < n; i++) {
      const r1 = Math.sin(i * 91.7) * 0.5 + 0.5;
      const r2 = Math.sin(i * 37.3) * 0.5 + 0.5;
      const span = view.x1 - view.x0 + 400;
      const prog = (t * (160 + r1 * 120) + r2 * span) % span;
      const x = view.x0 - 200 + (dx >= 0 ? prog : span - prog) * Math.abs(dx) + r2 * (view.x1 - view.x0) * Math.abs(dy);
      const y = view.y0 - 200 + (dy >= 0 ? prog : span - prog) * Math.abs(dy) + r1 * (view.y1 - view.y0) * Math.abs(dx);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + dx * 30 - dy * 6, y + dy * 30 + dx * 6, x + dx * 60, y + dy * 60);
      g.stroke();
    }
    g.restore();
  }

  onEvent(e: GameState['events'][number], s: GameState): void {
    const P = this.particles;
    switch (e.type) {
      case 'splash':
        P.burst(e.pos.x, e.pos.y, 14, 'rgba(253,246,227,0.9)', 160);
        P.ring(e.pos.x, e.pos.y, 30);
        break;
      case 'tileBroken':
        P.burst(e.pos.x, e.pos.y, 22, PAL.wood, 200, 2, 1);
        P.ring(e.pos.x, e.pos.y, 50);
        this.shake = Math.max(this.shake, 0.6);
        break;
      case 'build':
        P.burst(e.pos.x, e.pos.y, 16, '#D9C08F', 130, 2);
        P.ring(e.pos.x, e.pos.y, 40, 'rgba(255,200,87,0.8)');
        break;
      case 'hit':
        P.burst(e.pos.x, e.pos.y, 12, PAL.coral, 180);
        this.shake = Math.max(this.shake, 0.35);
        break;
      case 'wave':
        this.shake = Math.max(this.shake, 0.9);
        break;
      case 'thunder':
        this.shake = Math.max(this.shake, 0.3);
        break;
      case 'hookCatch': {
        const p = s.players[e.p]!;
        if (p.hook) P.ring(p.hook.pos.x, p.hook.pos.y, 22);
        break;
      }
      case 'harvest':
        P.burst(e.pos.x, e.pos.y, 10, e.node === 'rocher' ? '#BBB' : e.node === 'buisson' ? PAL.coral : PAL.leaf, 120, 2);
        break;
      case 'fragment':
      case 'offer':
        if (s.scene) {
          P.burst(s.scene.altar.x, s.scene.altar.y, 40, PAL.gold, 220);
          P.ring(s.scene.altar.x, s.scene.altar.y, 90, 'rgba(255,200,87,0.9)', 1.5);
        }
        break;
      default:
        break;
    }
  }

  floatText(x: number, y: number, text: string, color?: string): void {
    this.particles.text(x, y, text, color);
  }

  resetScene(): void {
    this.particles.clear();
  }

  /**
   * Image figée et reproductible de `s` à l'instant `time` (comparaisons d'images, captures) :
   * aucune trace de l'image précédente (particules, sillage du prédateur, cadrage, secousse).
   * Le hasard visuel passe par Math.random : le fixer avant l'appel rend l'image identique.
   */
  still(s: GameState, time: number): void {
    this.particles.clear();
    this.trail.clear();
    this.atmo.scatter();
    this.cam.reset();
    this.walk[0] = this.walk[1] = 0;
    this.shake = 0;
    this.time = time;
    this.render(s, 0, null);
  }
}
