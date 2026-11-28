import { expect, test } from '@playwright/test';
import { hideLiveLayers, pausedGame, SHOT, waitTitle } from './helpers';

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
});
