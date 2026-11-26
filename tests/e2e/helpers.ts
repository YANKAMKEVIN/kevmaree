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
