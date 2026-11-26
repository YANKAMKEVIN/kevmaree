import type { Player } from '../sim/types';
import { PAL } from './palette';

interface Look {
  skin: string;
  shirt: string;
  shirtDark: string;
  hair: string;
  accent: string;
}

export const LOOKS: [Look, Look] = [
  { skin: '#B9784F', shirt: '#F3E6CC', shirtDark: '#D8C6A3', hair: '#1E1612', accent: PAL.coral },
  { skin: '#F0C3A0', shirt: '#4FC1B5', shirtDark: '#2E9C92', hair: '#6B3B22', accent: '#E9B44C' },
];

/** Personnage vu de dessus, dessiné en formes peintes (silhouette lisible même petite). */
/** Les personnages sont dessinés un peu plus grands que nature pour rester lisibles sur mobile. */
const CHAR_SCALE = 1.3;

export function drawCharacter(g: CanvasRenderingContext2D, p: Player, t: number, walkPhase: number): void {
  const L = LOOKS[p.id];
  const { x, y } = p.pos;
  const ang = Math.atan2(p.facing.y, p.facing.x);
  g.save();
  g.translate(x, y);
  g.scale(CHAR_SCALE, CHAR_SCALE);

  if (p.state === 'down') {
    g.fillStyle = 'rgba(7,37,54,0.28)';
    g.beginPath();
    g.ellipse(2, 6, 20, 10, 0, 0, Math.PI * 2);
    g.fill();
    g.rotate(0.3);
    g.fillStyle = L.shirt;
    g.beginPath();
    g.ellipse(0, 0, 16, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = L.skin;
    g.beginPath();
    g.arc(15, -1, 7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = L.hair;
    g.beginPath();
    g.arc(17, -2, 6, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // Halo d'alerte
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    g.strokeStyle = `rgba(255,107,74,${0.4 + pulse * 0.5})`;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, y, 26 + pulse * 6, 0, Math.PI * 2);
    g.stroke();
    return;
  }

  if (p.state === 'swim') {
    const bob = Math.sin(t * 4 + p.id) * 1.5;
    g.strokeStyle = 'rgba(253,246,227,0.55)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(0, 4, 18 + Math.sin(t * 3) * 2, 9, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = L.shirt;
    g.beginPath();
    g.ellipse(0, 4 + bob, 11, 6, 0, 0, Math.PI);
    g.fill();
    drawHead(g, p.id, L, ang, bob);
    g.restore();
    return;
  }

  const moving = Math.hypot(p.vel.x, p.vel.y) > 15;
  const swing = moving ? Math.sin(walkPhase) * 5 : 0;
  const bounce = moving ? Math.abs(Math.sin(walkPhase)) * 1.5 : Math.sin(t * 2 + p.id) * 0.4;

  // Ombre
  g.fillStyle = 'rgba(7,37,54,0.3)';
  g.beginPath();
  g.ellipse(2, 9, 15, 8, 0, 0, Math.PI * 2);
  g.fill();

  g.translate(0, -bounce);
  // Corps orienté
  g.save();
  g.rotate(ang);
  // Bras
  g.fillStyle = L.skin;
  const armOff = p.hookCharge > 0 ? 4 : 0;
  g.beginPath();
  g.arc(2 + swing + armOff, -11, 4.2, 0, Math.PI * 2);
  g.arc(2 - swing + armOff, 11, 4.2, 0, Math.PI * 2);
  g.fill();
  // Torse
  g.fillStyle = L.shirtDark;
  g.beginPath();
  g.ellipse(-1, 0, 10, 13, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = L.shirt;
  g.beginPath();
  g.ellipse(0, 0, 9, 12, 0, 0, Math.PI * 2);
  g.fill();
  if (p.id === 1) {
    // Pendentif boussole
    g.fillStyle = PAL.gold;
    g.beginPath();
    g.arc(6, 0, 1.8, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  drawHead(g, p.id, L, ang, 0);
  g.restore();
}

function drawHead(g: CanvasRenderingContext2D, id: 0 | 1, L: Look, ang: number, dy: number): void {
  const fx = Math.cos(ang);
  const fy = Math.sin(ang);
  g.save();
  g.translate(fx * 2, fy * 2 + dy - 2);
  g.fillStyle = L.skin;
  g.beginPath();
  g.arc(0, 0, 8.5, 0, Math.PI * 2);
  g.fill();
  // Cheveux (à l'arrière de la tête par rapport au regard)
  g.fillStyle = L.hair;
  g.beginPath();
  g.arc(-fx * 2.5, -fy * 2.5, 8, 0, Math.PI * 2);
  g.fill();
  if (id === 0) {
    // Bandana corail
    g.strokeStyle = L.accent;
    g.lineWidth = 3.2;
    g.beginPath();
    g.arc(-fx * 1.5, -fy * 1.5, 7.2, ang + Math.PI * 0.45, ang + Math.PI * 1.55);
    g.stroke();
    g.fillStyle = L.accent;
    g.beginPath();
    g.arc(-fx * 9, -fy * 9, 2.6, 0, Math.PI * 2);
    g.fill();
  } else {
    // Chignon
    g.fillStyle = '#5A3019';
    g.beginPath();
    g.arc(-fx * 8, -fy * 8, 4.6, 0, Math.PI * 2);
    g.fill();
  }
  // Visage visible quand on regarde vers le bas
  if (fy > -0.2) {
    g.fillStyle = L.skin;
    g.beginPath();
    g.arc(fx * 2.5, fy * 2.5, 5.6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1B1410';
    const px = -fy;
    const py = fx;
    g.beginPath();
    g.arc(fx * 5 + px * 2.6, fy * 5 + py * 2.6, 1.2, 0, Math.PI * 2);
    g.arc(fx * 5 - px * 2.6, fy * 5 - py * 2.6, 1.2, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
