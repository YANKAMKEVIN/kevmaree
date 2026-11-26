/** Particules à pool fixe (aucune allocation par image). */
export interface Particle {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 0 | 1 | 2 | 3; // 0 point, 1 anneau, 2 éclat, 3 texte
  text: string;
  gravity: number;
}

export class Particles {
  private pool: Particle[];
  budget = 1;

  constructor(size = 600) {
    this.pool = Array.from({ length: size }, () => ({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, color: '#fff', kind: 0, text: '', gravity: 0 }));
  }

  spawn(o: Partial<Particle> & { x: number; y: number }): void {
    if (this.budget < 1 && Math.random() > this.budget) return;
    const p = this.pool.find((q) => !q.alive);
    if (!p) return;
    Object.assign(p, { alive: true, vx: 0, vy: 0, life: 0, max: 1, size: 3, color: '#fff', kind: 0, text: '', gravity: 0 }, o);
  }

  burst(x: number, y: number, n: number, color: string, speed = 120, kind: 0 | 2 = 0, life = 0.7): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, max: life * (0.6 + Math.random() * 0.6), size: 2 + Math.random() * 3, color, kind });
    }
  }

  ring(x: number, y: number, size: number, color = 'rgba(253,246,227,0.7)', life = 0.9): void {
    this.spawn({ x, y, kind: 1, size, color, max: life });
  }

  text(x: number, y: number, text: string, color = '#FDF6E3'): void {
    this.spawn({ x, y, vy: -38, kind: 3, text, color, max: 1.4 });
  }

  update(dt: number): void {
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.life += dt;
      if (p.life >= p.max) {
        p.alive = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.2 * dt;
      if (p.kind !== 3) p.vy *= 1 - 2.2 * dt;
    }
  }

  draw(g: CanvasRenderingContext2D): void {
    for (const p of this.pool) {
      if (!p.alive) continue;
      const k = p.life / p.max;
      const a = 1 - k;
      if (p.kind === 1) {
        g.globalAlpha = a * 0.8;
        g.strokeStyle = p.color;
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(p.x, p.y, p.size * (0.4 + k), p.size * (0.4 + k) * 0.55, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (p.kind === 3) {
        g.globalAlpha = Math.min(1, a * 2);
        g.font = '800 15px "Nunito Variable", sans-serif';
        g.textAlign = 'center';
        g.lineWidth = 4;
        g.strokeStyle = 'rgba(16,40,58,0.75)';
        g.strokeText(p.text, p.x, p.y);
        g.fillStyle = p.color;
        g.fillText(p.text, p.x, p.y);
      } else {
        g.globalAlpha = a;
        g.fillStyle = p.color;
        const s = p.size * (p.kind === 2 ? 1 : 1 - k * 0.5);
        g.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    g.globalAlpha = 1;
  }

  clear(): void {
    for (const p of this.pool) p.alive = false;
  }
}
