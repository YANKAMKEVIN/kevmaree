import { expect, test } from '@playwright/test';
import { gameState, trackErrors, waitTitle } from './helpers';

test.describe('robustesse de la sauvegarde dans le navigateur', () => {
  test('une sauvegarde illisible ne casse pas le jeu', async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      localStorage.setItem('kevmaree.save', '{ceci n’est pas du JSON');
      localStorage.setItem('kevmaree.settings', '"pas un objet"');
    });
    await waitTitle(page);
    await page.click('[data-act=continue]');
    await expect(page.locator('.toast.warn')).toBeVisible();
    await expect(page.locator('[data-screen=title]')).toBeVisible();
    await page.click('[data-act=new]');
    await page.click('[data-act=solo]');
    await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
    expect(errors).toEqual([]);
  });

  test('stockage local indisponible (navigation privée stricte) : on joue quand même', async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Accès refusé', 'SecurityError');
        },
      });
    });
    await waitTitle(page);
    await page.click('[data-act=new]');
    await page.click('[data-act=solo]');
    await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
    await page.keyboard.press('Escape');
    await page.click('[data-act=quit]');
    // La sauvegarde de secours en mémoire permet de reprendre pendant la session.
    await expect(page.locator('[data-act=continue]')).toBeVisible();
    await page.click('[data-act=continue]');
    await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
    expect(errors).toEqual([]);
  });

  test('stockage plein : le joueur est prévenu et la partie continue', async ({ page }) => {
    const errors = trackErrors(page);
    await waitTitle(page);
    await page.evaluate(() => {
      Storage.prototype.setItem = function () {
        throw new DOMException('Plein', 'QuotaExceededError');
      };
    });
    await page.click('[data-act=new]');
    await page.click('[data-act=solo]');
    await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
    await expect(page.locator('.toast.warn', { hasText: 'Sauvegarde impossible' })).toBeVisible();
    const t0 = await gameState<number>(page, 'g.state.time');
    await page.waitForTimeout(500);
    expect(await gameState<number>(page, 'g.state.time')).toBeGreaterThan(t0);
    expect(errors).toEqual([]);
  });
});
