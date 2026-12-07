/**
 * Texture répétée dessinée à l'échelle exacte de l'écran.
 *
 * Remplir l'écran avec un motif agrandi ou réduit (zoom de la caméra × densité de pixels) oblige
 * le navigateur à rééchantillonner chaque pixel, à chaque image : sur un téléphone d'entrée de
 * gamme (et sur l'émulateur Android sans carte graphique), c'était la plus grosse part du dessin.
 * On met plutôt la texture une fois à l'échelle de l'écran (bien filtrée), puis on la répète au
 * pixel près, sans rééchantillonnage. La tuile n'est refaite que si sa taille à l'écran change.
 */
export class DeviceTile {
  private canvas: HTMLCanvasElement | null = null;
  private pat: CanvasPattern | null = null;
  private src: CanvasImageSource | null = null;
  /** Côté de la tuile en pixels réels (0 : pas encore faite). */
  size = 0;
  /** Nombre de fois où la tuile a été refaite (tests, diagnostic). */
  rebuilds = 0;

  /** Motif d'une tuile de `size` pixels réels ; refait seulement si la taille ou l'image change. */
  pattern(g: CanvasRenderingContext2D, src: CanvasImageSource, size: number): CanvasPattern {
    if (this.pat && size === this.size && src === this.src) return this.pat;
    const c = (this.canvas ??= document.createElement('canvas'));
    c.width = size;
    c.height = size;
    const tg = c.getContext('2d')!;
    tg.imageSmoothingEnabled = true;
    tg.imageSmoothingQuality = 'high';
    tg.drawImage(src, 0, 0, size, size);
    this.pat = g.createPattern(c, 'repeat')!;
    this.size = size;
    this.src = src;
    this.rebuilds++;
    return this.pat;
  }
}

/** Côté (px réels) d'une répétition de `period` unités du monde à l'échelle `scale`, borné. */
export function tileSize(period: number, scale: number): number {
  return Math.min(4096, Math.max(8, Math.round(period * scale)));
}

/** Reste positif de `a` modulo `n`. */
export function wrap(a: number, n: number): number {
  return ((a % n) + n) % n;
}

/**
 * Remplit tout le canevas avec `src` répétée tous les `period` unités du monde, la répétition
 * ancrée au point du monde (`ax`, `ay`) — sous la transformation courante, qui doit être une
 * simple mise à l'échelle uniforme suivie d'une translation. Renvoie false sinon (rotation,
 * échelle non uniforme) : l'appelant dessine alors à l'ancienne.
 * `nearX`, `nearY` : point du monde proche du centre de l'écran, pour que l'arrondi de la taille
 * de tuile ne décale la texture que de façon imperceptible là où l'on regarde.
 */
export function fillTiled(
  g: CanvasRenderingContext2D,
  tile: DeviceTile,
  src: CanvasImageSource,
  period: number,
  ax: number,
  ay: number,
  nearX: number,
  nearY: number,
): boolean {
  const m = g.getTransform();
  if (m.b !== 0 || m.c !== 0 || !(m.a > 0) || Math.abs(m.a - m.d) > 1e-9) return false;
  const size = tileSize(period, m.a);
  const pat = tile.pattern(g, src, size);
  // Ancre ramenée près du centre de l'écran (même motif : on se déplace d'un nombre entier de périodes).
  const bx = ax + period * Math.round((nearX - ax) / period);
  const by = ay + period * Math.round((nearY - ay) / period);
  const ox = wrap(Math.round(m.e + m.a * bx), size);
  const oy = wrap(Math.round(m.f + m.d * by), size);
  const c = g.canvas;
  g.setTransform(1, 0, 0, 1, ox, oy);
  g.fillStyle = pat;
  g.fillRect(-ox, -oy, c.width, c.height);
  g.setTransform(m);
  return true;
}
