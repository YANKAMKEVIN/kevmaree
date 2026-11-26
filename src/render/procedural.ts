import { PAL } from './palette';

/** Textures de secours générées si une image manque (et utilisées dans les tests e2e sans assets). */
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

export function oceanTexture(): HTMLCanvasElement {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#1C8C9A';
  g.fillRect(0, 0, 256, 256);
  const r = seeded(7);
  for (let i = 0; i < 260; i++) {
    const x = r() * 256;
    const y = r() * 256;
    const w = 6 + r() * 22;
    g.strokeStyle = r() < 0.5 ? 'rgba(253,246,227,0.18)' : 'rgba(11,57,84,0.22)';
    g.lineWidth = 1.5 + r() * 2;
    for (const ox of [-256, 0, 256])
      for (const oy of [-256, 0, 256]) {
        g.beginPath();
        g.moveTo(x + ox - w / 2, y + oy);
        g.quadraticCurveTo(x + ox, y + oy - 3, x + ox + w / 2, y + oy);
        g.stroke();
      }
  }
  return c;
}

export function woodTexture(): HTMLCanvasElement {
  const [c, g] = canvas(128, 128);
  const r = seeded(3);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#9A7656' : '#8C6A4F';
    g.fillRect(0, i * 32, 128, 31);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, i * 32 + 30, 128, 2);
    for (let k = 0; k < 10; k++) {
      g.strokeStyle = 'rgba(60,40,25,0.25)';
      g.beginPath();
      const y = i * 32 + 4 + r() * 24;
      g.moveTo(r() * 128, y);
      g.lineTo(r() * 128, y + r() * 2);
      g.stroke();
    }
  }
  return c;
}

export function flatTexture(color: string, speck: string, seed: number): HTMLCanvasElement {
  const [c, g] = canvas(128, 128);
  g.fillStyle = color;
  g.fillRect(0, 0, 128, 128);
  const r = seeded(seed);
  for (let i = 0; i < 380; i++) {
    g.fillStyle = speck;
    g.globalAlpha = 0.15 + r() * 0.25;
    g.fillRect(r() * 128, r() * 128, 1 + r() * 2, 1 + r() * 2);
  }
  g.globalAlpha = 1;
  return c;
}

export const sandTexture = () => flatTexture(PAL.sand, '#B98E5A', 11);
export function grassTexture(): HTMLCanvasElement {
  const c = flatTexture('#74C25C', '#3D8A3E', 12);
  const g = c.getContext('2d')!;
  const r = seeded(21);
  for (let i = 0; i < 70; i++) {
    const x = r() * 128;
    const y = r() * 128;
    g.strokeStyle = r() < 0.5 ? 'rgba(47,122,58,0.55)' : 'rgba(182,227,106,0.6)';
    g.lineWidth = 1.4;
    for (const dx of [-3, 0, 3]) {
      g.beginPath();
      g.moveTo(x + dx * 0.4, y);
      g.quadraticCurveTo(x + dx, y - 3, x + dx * 1.3, y - 6);
      g.stroke();
    }
  }
  return c;
}

export function rockTexture(): HTMLCanvasElement {
  const c = flatTexture('#6B5F58', '#3A302B', 13);
  const g = c.getContext('2d')!;
  const r = seeded(31);
  g.strokeStyle = 'rgba(40,30,26,0.45)';
  g.lineWidth = 1.3;
  for (let i = 0; i < 14; i++) {
    let x = r() * 128;
    let y = r() * 128;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (r() - 0.5) * 22;
      y += (r() - 0.5) * 22;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = 'rgba(214,200,186,0.18)';
    g.beginPath();
    g.arc(r() * 128, r() * 128, 1 + r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}
