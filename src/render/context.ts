import type { Assets, AssetName } from './assets';
import type { Particles } from './particles';
import { grassTexture, oceanTexture, rockTexture, sandTexture, woodTexture } from './procedural';

export type Quality = 'high' | 'low';

/** Ressources de rendu partagées entre les couches. */
export class RenderKit {
  /** Motifs par texture puis par taille (pas de clé texte recomposée à chaque appel). */
  private patterns = new Map<string, Map<number, CanvasPattern>>();
  private sources = new Map<string, CanvasImageSource>();

  constructor(
    readonly g: CanvasRenderingContext2D,
    readonly assets: Assets,
    readonly particles: Particles,
  ) {}

  quality: Quality = 'high';

  img(name: AssetName): HTMLImageElement | undefined {
    return this.assets.get(name);
  }

  texture(name: 'tex_ocean' | 'tex_bois' | 'tex_sable' | 'tex_herbe' | 'tex_roche'): CanvasImageSource {
    let src = this.sources.get(name);
    if (!src) {
      src =
        this.img(name) ??
        { tex_ocean: oceanTexture, tex_bois: woodTexture, tex_sable: sandTexture, tex_herbe: grassTexture, tex_roche: rockTexture }[name]();
      this.sources.set(name, src);
    }
    return src;
  }

  /** Motif répétable ; `worldSize` = taille d'une répétition en px du monde. */
  pattern(g: CanvasRenderingContext2D, name: 'tex_ocean' | 'tex_bois' | 'tex_sable' | 'tex_herbe' | 'tex_roche', worldSize: number): CanvasPattern {
    let bySize = this.patterns.get(name);
    if (!bySize) {
      bySize = new Map();
      this.patterns.set(name, bySize);
    }
    let p = bySize.get(worldSize);
    if (!p) {
      const src = this.texture(name);
      const w = (src as HTMLImageElement).naturalWidth || (src as HTMLCanvasElement).width;
      p = g.createPattern(src, 'repeat')!;
      p.setTransform(new DOMMatrix().scale(worldSize / w));
      bySize.set(worldSize, p);
    }
    return p;
  }
}
