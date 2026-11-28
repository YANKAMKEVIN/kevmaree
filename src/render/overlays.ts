import type { GameState, Player } from '../sim/types';
import { PAL } from './palette';

/** Surcouches dessinées en coordonnées écran, après la scène : indices contextuels et flèche du Rôdeur. */

export interface HintProvider {
  /** Texte de l'indice et libellé de touche, ou null. */
  hint(p: Player): { key: string; text: string; progress?: number } | null;
}

type ToScreen = (x: number, y: number) => [number, number];

/** Flèche au bord de l'écran quand le Rôdeur rôde hors champ. */
export function drawPredatorPointer(g: CanvasRenderingContext2D, s: GameState, w: number, h: number, toScreen: ToScreen, t: number): void {
  const pr = s.predator;
  if (s.mode !== 'sea' || pr.mode === 'absent' || pr.mode === 'flee') return;
  const [x, y] = toScreen(pr.pos.x, pr.pos.y);
  const m = 34;
  if (x > m && y > m && x < w - m && y < h - m) return;
  const cx = Math.min(w - m, Math.max(m, x));
  const cy = Math.min(h - m, Math.max(m, y));
  const a = Math.atan2(y - h / 2, x - w / 2);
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

/** Bulle d'indice au-dessus de chaque joueur (touche + texte + progression éventuelle). */
export function drawHints(g: CanvasRenderingContext2D, s: GameState, hints: HintProvider, toScreen: ToScreen, zoom: number, t: number): void {
  for (const p of s.players) {
    const h = hints.hint(p);
    if (!h) continue;
    const [x, y0] = toScreen(p.pos.x, p.pos.y);
    const y = y0 - 44 * Math.max(0.8, zoom) - Math.sin(t * 3 + p.id) * 1.5;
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
