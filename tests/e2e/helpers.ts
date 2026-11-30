import { expect, type Page } from '@playwright/test';

/** Collecte les erreurs JS et console pour échouer si la page en produit. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

export async function gameState<T>(page: Page, pick: string): Promise<T> {
  return page.evaluate((expr) => {
    const g = (window as unknown as { __kevmaree?: { state: unknown; phase: string } }).__kevmaree;
    return new Function('g', `return ${expr};`)(g) as never;
  }, pick);
}

export async function waitTitle(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('[data-screen=title]')).toBeVisible({ timeout: 15_000 });
}

/** Options des captures de référence (à utiliser après `hideLiveLayers`). */
export const SHOT = {
  animations: 'disabled',
  caret: 'hide',
  maxDiffPixelRatio: 0.02,
} as const;

/**
 * Cache ce qui ne se fige pas : le canvas (partie vivante : démo du titre, vagues, particules)
 * et les messages éphémères. Les captures comparent l'interface posée par-dessus.
 */
export async function hideLiveLayers(page: Page): Promise<void> {
  await page.addStyleTag({ content: 'canvas.game { visibility: hidden !important; } .toasts { display: none !important; }' });
}

/** Lance une partie solo de graine fixe et la met en pause dès la première image dessinée. */
export async function pausedGame(page: Page, seed = 4242): Promise<void> {
  await page.evaluate(async (sd) => {
    const g = (window as unknown as { __kevmaree: { newGame(c: boolean, s: number): void; togglePause(): void } }).__kevmaree;
    g.newGame(false, sd);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    g.togglePause();
  }, seed);
  await expect(page.locator('[data-screen=pause]')).toBeVisible();
}


/** Masque tout sauf le canvas du jeu (HUD, menus, commandes tactiles, messages). */
export async function canvasOnly(page: Page): Promise<void> {
  await page.addStyleTag({ content: 'body *:not(canvas.game) { visibility: hidden !important; } canvas.game { visibility: visible !important; }' });
}

/**
 * Fige le canvas sur une image reproductible : partie de graine `seed`, modifiée par `tweak`
 * (code évalué avec `g` = le jeu et `s` = l'état), dessinée à l'instant `time` avec un Math.random fixé.
 */
export async function frozenFrame(page: Page, opts: { seed: number; coop?: boolean; time?: number; tweak?: string }): Promise<void> {
  await page.evaluate(
    ({ seed, coop, time, tweak }) => {
      type G = { newGame(c: boolean, s: number): void; state: unknown; freezeFrame(s: unknown, t: number): void; renderer: { quality: string } };
      const g = (window as unknown as { __kevmaree: G }).__kevmaree;
      g.renderer.quality = 'high';
      g.newGame(coop, seed);
      if (tweak) new Function('g', 's', tweak)(g, g.state);
      // mulberry32 : le même hasard visuel (gouttes, étincelles) à chaque exécution.
      let a = 12345;
      Math.random = () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      g.freezeFrame(g.state, time);
    },
    { seed: opts.seed, coop: !!opts.coop, time: opts.time ?? 1.5, tweak: opts.tweak ?? '' },
  );
}

/** Empreinte des pixels du canvas (pour vérifier qu'une image figée est bien reproductible). */
export async function canvasDigest(page: Page): Promise<{ hash: number; colors: number }> {
  return page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('canvas.game')!;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let hash = 2166136261;
    const seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4) {
      const v = (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!;
      hash = Math.imul(hash ^ v, 16777619);
      if (seen.size < 5000) seen.add(v >> 3);
    }
    return { hash: hash >>> 0, colors: seen.size };
  });
}

/**
 * Radeau agrandi (7 × 5 moins deux coins) : dégâts de tous paliers, lanternes, brasero, collecteur,
 * filet et voile. Code pour `frozenFrame({ tweak })`, à faire suivre de l'heure et de la météo voulues.
 */
export const BIG_RAFT = `
  const st = (kind) => ({ kind, timer: 3, ready: 1, cooking: 0, caught: [] });
  const T = s.raft.tiles;
  for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) if (!T[i + ',' + j]) T[i + ',' + j] = { hp: 100 - ((i * 7 + j * 3 + 40) % 5) * 18, station: null };
  T['2,1'].station = st('lanterne'); T['-2,-1'].station = st('brasero'); T['-3,2'].station = st('lanterne');
  T['0,2'].station = st('collecteur'); T['3,-2'].station = st('filet'); T['1,-1'].station = st('voile');
  delete T['3,2']; delete T['-3,-2'];
`;

/** Nuit noire et orage établi. */
export const NIGHT_STORM = `
  s.dayTime = 0.92;
  s.weather.kind = 'orage'; s.weather.prev = 'orage'; s.weather.blend = 1;
  s.weather.wind = 0.9; s.weather.windDir = 0.6; s.weather.flash = 0;
`;

/** Plein jour, temps calme. */
export const CALM_DAY = `s.dayTime = 0.45; s.weather.kind = 'calme'; s.weather.prev = 'calme'; s.weather.blend = 1; s.weather.wind = 0.2;`;
