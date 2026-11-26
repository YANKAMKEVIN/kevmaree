import type { Ground, IslandScene } from '../sim/types';

/**
 * Masques de côte organiques : la grille de l'île est lissée (flou sur la grille),
 * agrandie avec interpolation, puis seuillée avec un léger bruit pour un rivage naturel.
 * Calculé une seule fois par île (quelques millisecondes), jamais par frame.
 */
export interface MaskOptions {
  /** Taille d'une case en pixels du masque final. */
  cell: number;
  /** Seuil 0..1 : plus bas = forme plus large (lagon), plus haut = plus resserrée. */
  threshold: number;
  /** Amplitude du bruit de rivage. */
  wobble: number;
  seed: number;
}

function smoothGrid(sc: IslandScene, pred: (g: Ground) => boolean): { w: number; h: number; v: Float32Array } {
  const pad = 2;
  const w = sc.w + pad * 2;
  const h = sc.h + pad * 2;
  let v = new Float32Array(w * h);
  for (let j = 0; j < sc.h; j++) for (let i = 0; i < sc.w; i++) if (pred(sc.ground[j * sc.w + i]!)) v[(j + pad) * w + i + pad] = 1;
  // Deux passes de flou 3x3 pondéré : arrondit les angles de la grille.
  for (let pass = 0; pass < 2; pass++) {
    const o = new Float32Array(w * h);
    for (let j = 1; j < h - 1; j++)
      for (let i = 1; i < w - 1; i++) {
        let s = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) s += v[(j + dj) * w + i + di]! * (di === 0 && dj === 0 ? 4 : di === 0 || dj === 0 ? 2 : 1);
        o[j * w + i] = s / 16;
      }
    v = o;
  }
  return { w, h, v };
}

function noise(x: number, y: number, seed: number): number {
  return (
    Math.sin(x * 0.045 + seed) * 0.5 +
    Math.sin(y * 0.052 - seed * 1.7) * 0.5 +
    Math.sin((x + y) * 0.11 + seed * 0.3) * 0.35 +
    Math.sin((x - y) * 0.023 + seed * 2.1) * 0.6
  ) / 1.95;
}

/** Renvoie un canvas dont l'alpha vaut 1 sur la zone (bords anti-crénelés). Origine = case (0,0). */
export function landMask(sc: IslandScene, pred: (g: Ground) => boolean, o: MaskOptions): HTMLCanvasElement {
  const { w, h, v } = smoothGrid(sc, pred);
  const W = Math.ceil(sc.w * o.cell);
  const H = Math.ceil(sc.h * o.cell);
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const g = out.getContext('2d')!;
  const img = g.createImageData(W, H);
  const d = img.data;
  const aa = 0.035;
  for (let y = 0; y < H; y++) {
    const gy = y / o.cell + 2 - 0.5;
    const j0 = Math.max(0, Math.min(h - 2, Math.floor(gy)));
    const fy = Math.min(1, Math.max(0, gy - j0));
    for (let x = 0; x < W; x++) {
      const gx = x / o.cell + 2 - 0.5;
      const i0 = Math.max(0, Math.min(w - 2, Math.floor(gx)));
      const fx = Math.min(1, Math.max(0, gx - i0));
      // Interpolation bicubique simplifiée (smoothstep) : contours doux.
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const a = v[j0 * w + i0]! * (1 - sx) + v[j0 * w + i0 + 1]! * sx;
      const b = v[(j0 + 1) * w + i0]! * (1 - sx) + v[(j0 + 1) * w + i0 + 1]! * sx;
      const val = a * (1 - sy) + b * sy + noise(x * (64 / o.cell), y * (64 / o.cell), o.seed) * o.wobble;
      const t = (val - o.threshold) / aa;
      const alpha = t <= 0 ? 0 : t >= 1 ? 255 : Math.round(t * 255);
      d[(y * W + x) * 4 + 3] = alpha;
    }
  }
  g.putImageData(img, 0, 0);
  return out;
}

/** Remplit `fill` puis le découpe selon le masque. */
export function maskedLayer(mask: HTMLCanvasElement, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = mask.width;
  c.height = mask.height;
  const g = c.getContext('2d')!;
  paint(g);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask, 0, 0);
  return c;
}
