import { expect, test } from '@playwright/test';
import { BIG_RAFT, CALM_DAY, canvasOnly, frozenFrame, hideLiveLayers, NIGHT_STORM, pausedGame, SHOT, waitTitle } from './helpers';

/** Comme sur ordinateur (visual.canvas.spec.ts) : image figée, tolérance faible. */
const CANVAS_SHOT = { maxDiffPixels: 300, animations: 'disabled' } as const;

test.describe('captures de référence sur téléphone', () => {
  test('écran titre', async ({ page }) => {
    await waitTitle(page);
    await hideLiveLayers(page);
    await page.waitForTimeout(400);
    await expect(page).toHaveScreenshot('titre.png', SHOT);
  });

  test('en jeu : HUD et commandes tactiles', async ({ page }) => {
    await waitTitle(page);
    await hideLiveLayers(page);
    await pausedGame(page);
    await page.evaluate(() => (window as unknown as { __kevmaree: { menus: { close(): void } } }).__kevmaree.menus.close());
    await page.waitForTimeout(400);
    await expect(page.locator('.touch.visible')).toBeVisible();
    await expect(page).toHaveScreenshot('jeu.png', SHOT);
  });

  test('canvas du jeu en portrait, de jour', async ({ page }) => {
    await waitTitle(page);
    await canvasOnly(page);
    await frozenFrame(page, { seed: 4242, tweak: CALM_DAY });
    await expect(page.locator('canvas.game')).toHaveScreenshot('canvas-mer-jour.png', CANVAS_SHOT);
  });

  test('canvas du jeu en portrait : grand radeau, nuit d’orage', async ({ page }) => {
    await waitTitle(page);
    await canvasOnly(page);
    await frozenFrame(page, { seed: 77, coop: true, tweak: BIG_RAFT + NIGHT_STORM });
    await expect(page.locator('canvas.game')).toHaveScreenshot('canvas-grand-radeau-nuit.png', CANVAS_SHOT);
  });
});
