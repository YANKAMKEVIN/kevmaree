import { CFG } from '../config';
import type { GameState, Ground, IslandScene, ResourceNode } from '../sim/types';
import type { AssetName } from './assets';
import type { RenderKit } from './context';
import { landMask, maskedLayer } from './coast';
import { PAL } from './palette';

const T = CFG.tile;

const NODE_SPRITE: Partial<Record<string, AssetName>> = {
  palmier: 'pr_palmier',
  rocher: 'pr_rocher',
  buisson: 'pr_buisson',
  coffre: 'ico_coffre',
};

const NODE_SIZE: Record<string, number> = { palmier: 132, rocher: 74, buisson: 64, coffre: 48, mare: 0 };

/** Sol de l'île pré-rendu une fois : lagon, plage, intérieur et lave aux contours organiques. */
export class IslandCache {
  private canvas: HTMLCanvasElement | null = null;
  private id = '';
  private scale = 1;

  draw(k: RenderKit, sc: IslandScene, seed: number): void {
    const id = `${sc.islandId}:${seed}:${k.quality}`;
    if (id !== this.id || !this.canvas) this.build(k, sc, id);
    k.g.drawImage(this.canvas!, 0, 0, sc.w * T, sc.h * T);
  }

  private build(k: RenderKit, sc: IslandScene, id: string): void {
    this.id = id;
    this.scale = k.quality === 'high' ? 1 : 0.5;
    const c = document.createElement('canvas');
    c.width = Math.ceil(sc.w * T * this.scale);
    c.height = Math.ceil(sc.h * T * this.scale);
    const g = c.getContext('2d')!;
    const cell = T * this.scale;
    const seed = sc.islandId.length * 1.7 + sc.w * 0.13;
    const isLand = (x: Ground) => x !== 0;
    const mask = (pred: (x: Ground) => boolean, threshold: number, wobble: number) => landMask(sc, pred, { cell, threshold, wobble, seed });
    const tint = (m: HTMLCanvasElement, color: string) =>
      maskedLayer(m, (lg) => {
        lg.fillStyle = color;
        lg.fillRect(0, 0, m.width, m.height);
      });
    const textured = (m: HTMLCanvasElement, tex: 'tex_sable' | 'tex_herbe' | 'tex_roche', size: number) =>
      maskedLayer(m, (lg) => {
        lg.scale(this.scale, this.scale);
        lg.fillStyle = k.pattern(lg, tex, size);
        lg.fillRect(0, 0, sc.w * T, sc.h * T);
      });

    // Lagon : eau turquoise claire, puis liseré d'écume.
    g.drawImage(tint(mask(isLand, 0.1, 0.05), 'rgba(46,196,182,0.38)'), 0, 0);
    g.drawImage(tint(mask(isLand, 0.2, 0.05), 'rgba(110,222,206,0.45)'), 0, 0);
    g.drawImage(tint(mask(isLand, 0.27, 0.05), 'rgba(253,246,227,0.55)'), 0, 0);
    // Sable mouillé puis sable sec, avec une ombre portée vers le bas pour le relief.
    const sand = mask(isLand, 0.36, 0.06);
    g.drawImage(tint(mask(isLand, 0.3, 0.06), 'rgba(176,138,88,0.75)'), 0, 0);
    g.drawImage(tint(sand, 'rgba(120,86,48,0.35)'), 0, 4 * this.scale);
    g.drawImage(textured(sand, 'tex_sable', 256), 0, 0);

    const interior: Ground | null = sc.islandId === 'palmes' ? 2 : sc.islandId === 'recifs' ? null : 3;
    if (interior !== null) {
      const inner = mask((x) => x === interior || x === 4, 0.48, 0.09);
      g.save();
      g.shadowColor = 'rgba(40,30,20,0.35)';
      g.shadowBlur = 14 * this.scale;
      g.shadowOffsetY = 6 * this.scale;
      g.drawImage(textured(inner, interior === 2 ? 'tex_herbe' : 'tex_roche', 256), 0, 0);
      g.restore();
      // Bord clair légèrement en retrait : herbe plus jeune / roche polie.
      const rim = mask((x) => x === interior || x === 4, 0.56, 0.09);
      g.globalAlpha = 0.18;
      g.drawImage(tint(rim, interior === 2 ? '#B6E36A' : '#C9B8A6'), 0, 0);
      g.globalAlpha = 1;
    }
    const lavaCells = sc.ground.some((x) => x === 4);
    if (lavaCells) {
      g.save();
      g.shadowColor = PAL.coral;
      g.shadowBlur = 26 * this.scale;
      g.drawImage(tint(mask((x) => x === 4, 0.42, 0.1), '#E2531F'), 0, 0);
      g.restore();
      g.drawImage(tint(mask((x) => x === 4, 0.58, 0.12), '#FF8F3A'), 0, 0);
      g.drawImage(tint(mask((x) => x === 4, 0.74, 0.14), '#FFD166'), 0, 0);
    }
    g.scale(this.scale, this.scale);
    // Ponton
    g.fillStyle = PAL.woodDark;
    g.fillRect(sc.dock.x - 22, sc.dock.y - 10, 44, T * 1.6);
    g.fillStyle = PAL.wood;
    for (let q = 0; q < 6; q++) g.fillRect(sc.dock.x - 20, sc.dock.y - 8 + q * 17, 40, 13);
    // Radeau amarré
    const rx = sc.dock.x - T * 1.5;
    const ry = sc.dock.y + T * 1.4;
    g.fillStyle = 'rgba(7,37,54,0.35)';
    g.fillRect(rx + 6, ry + 8, T * 3, T * 2);
    g.fillStyle = k.pattern(g, 'tex_bois', 128);
    g.fillRect(rx, ry, T * 3, T * 2);
    g.strokeStyle = 'rgba(40,25,15,0.6)';
    g.lineWidth = 2;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) g.strokeRect(rx + i * T, ry + j * T, T, T);
    this.canvas = c;
  }
}

function drawNode(k: RenderKit, n: ResourceNode, time: number): void {
  const g = k.g;
  if (n.kind === 'mare') {
    g.save();
    g.fillStyle = 'rgba(46,196,182,0.75)';
    g.strokeStyle = 'rgba(253,246,227,0.8)';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(n.pos.x, n.pos.y, 38, 24, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    if (n.uses > 0) {
      const a = time * 1.5 + n.id;
      g.fillStyle = 'rgba(253,246,227,0.9)';
      g.beginPath();
      g.ellipse(n.pos.x + Math.cos(a) * 14, n.pos.y + Math.sin(a) * 7, 6, 2.5, a + Math.PI / 2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    return;
  }
  const img = k.img(NODE_SPRITE[n.kind]!);
  const depleted = n.uses <= 0;
  const size = NODE_SIZE[n.kind]! * (depleted ? 0.8 : 1);
  g.save();
  g.translate(n.pos.x, n.pos.y);
  g.globalAlpha = depleted ? 0.45 : 1;
  g.fillStyle = 'rgba(7,37,54,0.25)';
  g.beginPath();
  g.ellipse(6, 10, size * 0.32, size * 0.16, 0, 0, Math.PI * 2);
  g.fill();
  if (n.kind === 'palmier') g.rotate(Math.sin(time * 0.9 + n.id) * 0.05);
  if (img) g.drawImage(img, -size / 2, -size / 2, size, size);
  else {
    g.fillStyle = n.kind === 'palmier' ? PAL.leaf : n.kind === 'rocher' ? '#888' : n.kind === 'buisson' ? '#3E8E4A' : '#7A4E2D';
    g.beginPath();
    g.arc(0, 0, size * 0.3, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** Le Phare d'Aube, vu de trois quarts : socle, tour rayée, lanterne (allumée à la victoire). */
function drawLighthouse(g: CanvasRenderingContext2D, lit: boolean, time: number): void {
  g.shadowBlur = 0;
  g.fillStyle = 'rgba(7,37,54,0.3)';
  g.beginPath();
  g.ellipse(14, 34, 70, 26, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#7C736C';
  g.beginPath();
  g.ellipse(0, 26, 62, 24, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#958B83';
  g.beginPath();
  g.ellipse(0, 20, 56, 20, 0, 0, Math.PI * 2);
  g.fill();
  // Tour
  const H = 150;
  const grad = g.createLinearGradient(-26, 0, 26, 0);
  grad.addColorStop(0, '#E9DDC6');
  grad.addColorStop(0.5, '#FDF6E3');
  grad.addColorStop(1, '#CBBEA6');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(-28, 20);
  g.lineTo(-18, 20 - H);
  g.lineTo(18, 20 - H);
  g.lineTo(28, 20);
  g.closePath();
  g.fill();
  g.fillStyle = PAL.coral;
  for (const y of [-12, -62, -108]) {
    const w0 = 28 - ((20 - y) / H) * 10;
    const w1 = 28 - ((20 - (y - 18)) / H) * 10;
    g.beginPath();
    g.moveTo(-w0, y);
    g.lineTo(-w1, y - 18);
    g.lineTo(w1, y - 18);
    g.lineTo(w0, y);
    g.closePath();
    g.fill();
  }
  g.strokeStyle = PAL.ink;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-28, 20);
  g.lineTo(-18, 20 - H);
  g.lineTo(18, 20 - H);
  g.lineTo(28, 20);
  g.stroke();
  // Galerie et lanterne
  const top = 20 - H;
  g.fillStyle = PAL.ink;
  g.fillRect(-26, top - 6, 52, 8);
  g.fillStyle = lit ? '#FFE8A3' : '#5D6B73';
  if (lit) {
    g.shadowColor = PAL.gold;
    g.shadowBlur = 40;
  }
  g.fillRect(-14, top - 30, 28, 24);
  g.shadowBlur = 0;
  g.strokeRect(-14, top - 30, 28, 24);
  g.fillStyle = PAL.coral;
  g.beginPath();
  g.moveTo(-18, top - 30);
  g.lineTo(0, top - 48);
  g.lineTo(18, top - 30);
  g.closePath();
  g.fill();
  g.stroke();
  if (lit) {
    const a = time * 0.9;
    g.save();
    g.translate(0, top - 18);
    g.rotate(a);
    const beam = g.createLinearGradient(0, 0, 420, 0);
    beam.addColorStop(0, 'rgba(255,232,163,0.7)');
    beam.addColorStop(1, 'rgba(255,232,163,0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(420, -60);
    g.lineTo(420, 60);
    g.closePath();
    g.fill();
    g.restore();
  }
}

export function drawIslandScene(k: RenderKit, s: GameState, cache: IslandCache, time: number, drawActors: () => void): void {
  const sc = s.scene!;
  const g = k.g;
  cache.draw(k, sc, s.seed);
  // Dalles
  sc.plates.forEach((pl, i) => {
    const on = s.players.some((p) => p.state === 'ok' && Math.hypot(p.pos.x - pl.x, p.pos.y - pl.y) < CFG.island.plateRadius);
    g.save();
    g.translate(pl.x, pl.y);
    g.fillStyle = '#8D8A80';
    g.beginPath();
    g.arc(0, 0, 26, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = on || sc.solved ? PAL.gold : sc.offered ? 'rgba(255,200,87,0.55)' : 'rgba(40,40,40,0.4)';
    g.lineWidth = 3;
    if (on || sc.solved) {
      g.shadowColor = PAL.gold;
      g.shadowBlur = 16;
    }
    g.beginPath();
    g.arc(0, 0, 18, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    for (let r = 0; r < 6; r++) {
      const a = (r / 6) * Math.PI * 2 + time * (on ? 1.5 : 0.2) + i;
      g.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      g.lineTo(Math.cos(a) * 16, Math.sin(a) * 16);
    }
    g.stroke();
    g.restore();
  });
  // Autel
  const img = k.img('pr_autel');
  g.save();
  g.translate(sc.altar.x, sc.altar.y);
  if (sc.offered && !sc.solved) {
    const k2 = sc.plateT / CFG.island.plateHold;
    g.shadowColor = PAL.gold;
    g.shadowBlur = 20 + k2 * 40;
  }
  if (sc.islandId === 'phare') drawLighthouse(g, sc.solved, time);
  else if (img) g.drawImage(img, -64, -64, 128, 128);
  else {
    g.fillStyle = '#9A968A';
    g.fillRect(-40, -40, 80, 80);
  }
  g.restore();
  if (sc.solved) {
    // Colonne de lumière
    const grad = g.createLinearGradient(sc.altar.x, sc.altar.y, sc.altar.x, sc.altar.y - 260);
    grad.addColorStop(0, 'rgba(255,200,87,0.55)');
    grad.addColorStop(1, 'rgba(255,200,87,0)');
    g.fillStyle = grad;
    g.fillRect(sc.altar.x - 18, sc.altar.y - 260, 36, 260);
  }
  // Ressources et acteurs triés en profondeur
  const nodes = [...sc.nodes].sort((a, b) => a.pos.y - b.pos.y);
  for (const n of nodes) if (n.kind === 'mare') drawNode(k, n, time);
  for (const n of nodes) if (n.kind !== 'mare' && n.kind !== 'palmier') drawNode(k, n, time);
  drawActors();
  for (const n of nodes) if (n.kind === 'palmier') drawNode(k, n, time);
}
