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

