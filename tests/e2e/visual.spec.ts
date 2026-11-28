import { expect, test } from '@playwright/test';
import { gameState, hideLiveLayers, pausedGame, SHOT, waitTitle } from './helpers';

/**
 * Captures de référence des écrans (régression visuelle).
 * Le canvas de jeu est masqué : il montre une partie vivante (démo du titre, vagues, particules),
 * donc jamais deux fois la même image. Ce qui est comparé, c'est toute l'interface par-dessus.
 * Mettre à jour après un changement voulu : `npx playwright test visual --update-snapshots`.
 */


test.describe('captures de référence', () => {
  test.beforeEach(async ({ page }) => {
    await waitTitle(page);
    await hideLiveLayers(page);
    await page.waitForTimeout(400);
  });

  test('écran titre', async ({ page }) => {
    await expect(page).toHaveScreenshot('titre.png', SHOT);
  });

  test('choix du mode', async ({ page }) => {
    await page.click('[data-act=new]');
    await expect(page.locator('[data-screen=modes]')).toBeVisible();
    await expect(page).toHaveScreenshot('modes.png', SHOT);
  });

  test('commandes', async ({ page }) => {
    await page.click('[data-act=controls]');
    await expect(page.locator('[data-screen=controls]')).toBeVisible();
    await expect(page).toHaveScreenshot('commandes.png', SHOT);
  });

  test('options', async ({ page }) => {
    await page.click('[data-act=options]');
    await expect(page.locator('[data-screen=options]')).toBeVisible();
    await expect(page).toHaveScreenshot('options.png', SHOT);
  });

  test('pause en jeu, avec le HUD derrière', async ({ page }) => {
    await pausedGame(page);
    await expect(page.locator('.hud')).toBeVisible();
    await expect(page).toHaveScreenshot('pause.png', SHOT);
  });

  test('carte du large', async ({ page }) => {
    await pausedGame(page);
    await page.evaluate(() => {
      const g = (window as unknown as { __kevmaree: { state: unknown; menus: { map(s: unknown): void } } }).__kevmaree;
      g.menus.map(g.state);
    });
    await expect(page.locator('[data-screen=map]')).toBeVisible();
    await expect(page).toHaveScreenshot('carte.png', SHOT);
  });

  test('fin de partie gagnée', async ({ page }) => {
    await pausedGame(page);
    await page.evaluate(() => {
      type S = { mode: string; time: number; day: number; stats: Record<string, number> };
      const g = (window as unknown as { __kevmaree: { state: S; menus: { end(s: S): void } } }).__kevmaree;
      const s = g.state;
      s.mode = 'won';
      s.time = 14 * 60 + 7;
      s.day = 3;
      Object.assign(s.stats, { hooked: 42, fish: 9, repelled: 4, built: 11, revives: 2 });
      g.menus.end(s);
    });
    await expect(page.locator('[data-screen=end]')).toBeVisible();
    expect(await gameState<string>(page, 'g.state.mode')).toBe('won');
    await expect(page).toHaveScreenshot('fin.png', SHOT);
  });
});
