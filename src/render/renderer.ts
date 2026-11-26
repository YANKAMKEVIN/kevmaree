import { CFG } from '../config';
import { dist, lerp } from '../core/vec';
import { raftRadius } from '../sim/raft';
import type { GameState, Player } from '../sim/types';
import type { Assets } from './assets';
import { Atmosphere } from './atmosphere';
import { drawCharacter } from './characters';
import { RenderKit, type Quality } from './context';
import { drawIslandScene, IslandCache } from './islandLayer';
import { PAL } from './palette';
import { Particles } from './particles';
import { drawBuildGhosts, drawDebris, drawFoam, drawOcean, drawStations, PredatorTrail, RaftCache, type View } from './seaLayer';

export interface HintProvider {
  /** Texte de l'indice et libellé de touche, ou null. */
  hint(p: Player): { key: string; text: string; progress?: number } | null;
}

/** La scène d'île reste affichée pendant la victoire (on y rallume le phare). */
function onIsland(s: GameState): boolean {
  return !!s.scene && (s.mode === 'island' || s.mode === 'won' || s.mode === 'lost');
}

export class Renderer {
  readonly g: CanvasRenderingContext2D;
  readonly particles = new Particles();
  readonly kit: RenderKit;
  private atmo = new Atmosphere();
  private raft = new RaftCache();
  private island = new IslandCache();
  private trail = new PredatorTrail();
  private walk = [0, 0];
  w = 0;
  h = 0;
  dpr = 1;
  cam = { x: 0, y: 0, zoom: 1 };
  shake = 0;
  shakeEnabled = true;
  private lastMode = '';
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

  toScreen = (x: number, y: number): [number, number] => [(x - this.cam.x) * this.cam.zoom + this.w / 2, (y - this.cam.y) * this.cam.zoom + this.h / 2];

  toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.w / 2) / this.cam.zoom + this.cam.x, y: (sy - this.h / 2) / this.cam.zoom + this.cam.y };
  }

  private updateCamera(s: GameState, dt: number): void {
    const [a, b] = s.players;
    const mid = { x: (a.pos.x + b.pos.x) / 2, y: (a.pos.y + b.pos.y) / 2 };
    const minDim = Math.min(this.w, this.h);
    let tx: number;
    let ty: number;
    let tz: number;
    if (onIsland(s)) {
      const spread = dist(a.pos, b.pos);
      const want = Math.max(640, spread + 360);
      tz = Math.min(1.5, Math.max(0.45, minDim / want));
      tx = mid.x;
      ty = mid.y;
      if (s.mode === 'won') {
        // Victoire : la caméra remonte vers le phare rallumé.
        tx = s.scene!.altar.x;
        ty = s.scene!.altar.y - 80;
        tz = Math.min(1.1, tz);
      }
      const sw = s.scene!.w * CFG.tile;
      const sh = s.scene!.h * CFG.tile;
      const hw = this.w / 2 / tz;
      const hh = this.h / 2 / tz;
      tx = sw > hw * 2 ? Math.min(sw - hw, Math.max(hw, tx)) : sw / 2;
      ty = sh > hh * 2 ? Math.min(sh - hh, Math.max(hh, ty)) : sh / 2;
    } else {
      const R = raftRadius(s.raft.tiles);
      const want = Math.max(760, R * 2 + 420);
      tz = Math.min(1.5, Math.max(0.42, minDim / want));
      tx = mid.x * 0.35;
      ty = mid.y * 0.35;
    }
    const snap = this.lastMode !== s.mode;
    this.lastMode = s.mode;
    const k = snap ? 1 : 1 - Math.exp(-dt * 4);
    this.cam.x = lerp(this.cam.x, tx, k);
    this.cam.y = lerp(this.cam.y, ty, k);
    this.cam.zoom = lerp(this.cam.zoom, tz, snap ? 1 : 1 - Math.exp(-dt * 2));
  }

  private view(): View {
    const hw = this.w / 2 / this.cam.zoom;
    const hh = this.h / 2 / this.cam.zoom;
    return { x0: this.cam.x - hw, y0: this.cam.y - hh, x1: this.cam.x + hw, y1: this.cam.y + hh };
  }

  render(s: GameState, dt: number, hints: HintProvider | null): void {
    this.time += dt;
    const t = this.time;
    const g = this.g;
    this.updateCamera(s, dt);
    this.particles.update(dt);
    for (const p of s.players) if (Math.hypot(p.vel.x, p.vel.y) > 15) this.walk[p.id]! += dt * 12;
    this.trail.update(s.predator.pos.x, s.predator.pos.y, s.predator.mode === 'absent');

    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = this.atmo.baseColor(s);
    g.fillRect(0, 0, this.w, this.h);

    let sx = 0;
    let sy = 0;
    if (this.shake > 0 && this.shakeEnabled) {
      sx = (Math.random() - 0.5) * this.shake * 14;
      sy = (Math.random() - 0.5) * this.shake * 14;
    }
    this.shake = Math.max(0, this.shake - dt * 2.5);

    g.save();
    g.translate(this.w / 2 + sx, this.h / 2 + sy);
    g.scale(this.cam.zoom, this.cam.zoom);
    g.translate(-this.cam.x, -this.cam.y);
    const view = this.view();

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
      drawFoam(this.kit, s, t);
      this.raft.draw(this.kit, s);
      drawBuildGhosts(this.kit, s, t);
      drawStations(this.kit, s, t);
      this.drawActors(s, t);
      g.restore();
    }
    this.particles.draw(g);
    this.drawWind(s, view, t);
    g.restore();

    this.atmo.tint(g, s, this.w, this.h);
    this.atmo.night(g, s, this.w, this.h, this.toScreen, this.cam.zoom, this.kit.quality);
    this.atmo.fog(g, s, this.w, this.h, t);
    this.atmo.rain(g, s, this.w, this.h, dt, this.kit.quality);
    this.atmo.flash(g, s, this.w, this.h);
    this.drawPredatorPointer(s, t);
    if (hints) this.drawHints(s, hints, t);
  }

  private drawActors(s: GameState, t: number): void {
    const g = this.g;
    for (const p of s.players) this.drawHook(p, s);
    const order = [...s.players].sort((a, b) => a.pos.y - b.pos.y);
    for (const p of order) drawCharacter(g, p, t, this.walk[p.id]!);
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
      const R = raftRadius(s.raft.tiles);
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

  private drawPredatorPointer(s: GameState, t: number): void {
    const pr = s.predator;
    if (s.mode !== 'sea' || pr.mode === 'absent' || pr.mode === 'flee') return;
    const [x, y] = this.toScreen(pr.pos.x, pr.pos.y);
    const m = 34;
    if (x > m && y > m && x < this.w - m && y < this.h - m) return;
    const cx = Math.min(this.w - m, Math.max(m, x));
    const cy = Math.min(this.h - m, Math.max(m, y));
    const a = Math.atan2(y - this.h / 2, x - this.w / 2);
    const g = this.g;
    g.save();
    g.translate(cx, cy);
    g.rotate(a);
    g.globalAlpha = 0.6 + Math.sin(t * 6) * 0.3;
    g.fillStyle = PAL.coral;
    g.beginPath();
    g.moveTo(16, 0);
    g.lineTo(-8, -11);
    g.lineTo(-8, 11);
    g.closePath();
    g.fill();
    g.restore();
  }

  private drawHints(s: GameState, hints: HintProvider, t: number): void {
    const g = this.g;
    for (const p of s.players) {
      const h = hints.hint(p);
      if (!h) continue;
      const [x, y0] = this.toScreen(p.pos.x, p.pos.y);
      const y = y0 - 44 * Math.max(0.8, this.cam.zoom) - Math.sin(t * 3 + p.id) * 1.5;
      g.save();
      g.font = '800 13px "Nunito Variable", sans-serif';
      const tw = g.measureText(h.text).width;
      g.font = '900 12px "Nunito Variable", sans-serif';
      const kw = h.key ? Math.max(22, g.measureText(h.key).width + 12) : 0;
      const w = tw + kw + (h.key ? 26 : 20);
      const bx = x - w / 2;
      g.fillStyle = 'rgba(16,40,58,0.82)';
      g.beginPath();
      g.roundRect(bx, y - 15, w, 30, 15);
      g.fill();
      g.strokeStyle = p.id === 0 ? 'rgba(255,107,74,0.9)' : 'rgba(46,196,182,0.95)';
      g.lineWidth = 2;
      g.stroke();
      let cx = bx + 10;
      if (h.key) {
        g.fillStyle = PAL.foam;
        g.beginPath();
        g.roundRect(cx, y - 10, kw, 20, 6);
        g.fill();
        g.fillStyle = PAL.ink;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(h.key, cx + kw / 2, y + 1);
        cx += kw + 8;
      }
      g.font = '800 13px "Nunito Variable", sans-serif';
      g.fillStyle = PAL.foam;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(h.text, cx, y + 1);
      if (h.progress !== undefined) {
        g.strokeStyle = PAL.gold;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(bx + 12, y + 13);
        g.lineTo(bx + 12 + (w - 24) * Math.min(1, h.progress), y + 13);
        g.stroke();
      }
      g.restore();
    }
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
}
