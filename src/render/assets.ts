import { fallbackIcon, hasFallbackIcon } from '../ui/fallbackIcons';

/** Chargement des images générées (WebP). Toute image manquante a un rendu de secours procédural. */
export const ASSET_NAMES = [
  'titre',
  'ile_palmes',
  'ile_recifs',
  'ile_volcan',
  'phare',
  'fin',
  'naufrage',
  'tex_ocean',
  'tex_bois',
  'tex_sable',
  'tex_herbe',
  'tex_roche',
  'ico_bois',
  'ico_fibre',
  'ico_ferraille',
  'ico_coco',
  'ico_poisson',
  'ico_poisson_grille',
  'ico_eau',
  'ico_pierre',
  'ico_baie',
  'ico_fragment',
  'ico_coffre',
  'st_collecteur',
  'st_brasero',
  'st_voile',
  'st_filet',
  'st_lanterne',
  'pr_palmier',
  'pr_rocher',
  'pr_buisson',
  'pr_autel',
  'portrait_lio',
  'portrait_maelle',
] as const;

export type AssetName = (typeof ASSET_NAMES)[number];

export const assetUrl = (name: AssetName): string => `${import.meta.env.BASE_URL}assets/${name}.webp`;

export class Assets {
  private imgs = new Map<AssetName, HTMLImageElement>();
  private fallbacks = new Map<AssetName, HTMLImageElement>();

  loaded(): AssetName[] {
    return [...this.imgs.keys()];
  }

  get(name: AssetName): HTMLImageElement | undefined {
    return this.imgs.get(name) ?? this.fallbacks.get(name);
  }

  async load(onProgress?: (k: number) => void): Promise<void> {
    let done = 0;
    await Promise.all(
      ASSET_NAMES.map(
        (name) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.decoding = 'async';
            img.onload = () => {
              this.imgs.set(name, img);
              onProgress?.(++done / ASSET_NAMES.length);
              resolve();
            };
            img.onerror = () => {
              // Image générée absente : on charge la version vectorielle si elle existe.
              if (!hasFallbackIcon(name)) {
                onProgress?.(++done / ASSET_NAMES.length);
                resolve();
                return;
              }
              const fb = new Image();
              fb.onload = () => {
                this.fallbacks.set(name, fb);
                onProgress?.(++done / ASSET_NAMES.length);
                resolve();
              };
              fb.onerror = () => {
                onProgress?.(++done / ASSET_NAMES.length);
                resolve();
              };
              fb.src = fallbackIcon(name);
            };
            img.src = assetUrl(name);
          }),
      ),
    );
  }
}
