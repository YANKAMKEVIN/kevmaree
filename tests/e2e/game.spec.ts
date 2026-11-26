import { expect, test } from '@playwright/test';
import { gameState, trackErrors, waitTitle } from './helpers';

test.describe('Kevmarée dans le navigateur', () => {
  test('l’écran titre se charge sans erreur', async ({ page }) => {
    const errors = trackErrors(page);
    await waitTitle(page);
    await expect(page.locator('.logo')).toContainText('Kev');
    await expect(page.locator('[data-act=new]')).toBeVisible();
    await page.waitForTimeout(800);
    expect(errors).toEqual([]);
  });

  test('partie solo : on joue, on met en pause, on sauvegarde et on reprend', async ({ page }) => {
    const errors = trackErrors(page);
    await waitTitle(page);
    await page.click('[data-act=new]');
    await page.click('[data-act=solo]');
    await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
    expect(await gameState<boolean>(page, 'g.state.players[1].ai')).toBe(true);

    // Déplacement de Lio au clavier (codes physiques : marche en AZERTY comme en QWERTY).
    const before = await gameState<{ x: number }>(page, 'g.state.players[0].pos');
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(500);
    await page.keyboard.up('KeyD');
    const after = await gameState<{ x: number }>(page, 'g.state.players[0].pos');
    expect(after.x).toBeGreaterThan(before.x + 10);

    await page.keyboard.press('Escape');
    await expect(page.locator('[data-screen=pause]')).toBeVisible();
    await page.click('[data-act=quit]');
    await expect(page.locator('[data-screen=title]')).toBeVisible();
    await expect(page.locator('[data-act=continue]')).toBeVisible();

    await page.reload();
    await expect(page.locator('[data-act=continue]')).toBeVisible({ timeout: 15_000 });
    await page.click('[data-act=continue]');
    await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
    expect(await gameState<number>(page, 'g.state.time')).toBeGreaterThan(0.4);
    expect(errors).toEqual([]);
  });

  test('coop locale : deux joueurs humains au clavier', async ({ page }) => {
    await waitTitle(page);
    await page.click('[data-act=new]');
    await page.click('[data-act=coop]');
    await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
    expect(await gameState<boolean>(page, 'g.state.players[1].ai')).toBe(false);
    const before = await gameState<{ x: number }>(page, 'g.state.players[1].pos');
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(500);
    await page.keyboard.up('ArrowLeft');
    const after = await gameState<{ x: number }>(page, 'g.state.players[1].pos');
    expect(after.x).toBeLessThan(before.x - 10);
  });

  test('parcours complet joué par les IA jusqu’au phare', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await page.goto('/?bot&speed=40&seed=3');
    await expect
      .poll(() => gameState<string>(page, 'g.phase'), { timeout: 200_000, intervals: [2000] })
      .toBe('ended');
    expect(await gameState<string>(page, 'g.state.mode')).toBe('won');
    expect(await gameState<number>(page, 'g.state.fragments.length')).toBe(3);
    await expect(page.locator('[data-screen=end]')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
