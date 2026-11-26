import { expect, test } from '@playwright/test';
import { gameState, trackErrors, waitTitle } from './helpers';

test('mobile : contrôles tactiles visibles et joystick fonctionnel', async ({ page }) => {
  const errors = trackErrors(page);
  await waitTitle(page);
  await page.tap('[data-act=new]');
  await page.tap('[data-act=solo]');
  await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
  await expect(page.locator('.touch.visible')).toBeVisible();
  await expect(page.locator('.tb-hook')).toBeVisible();
  await expect(page.locator('.tb-action')).toBeVisible();
  const vp = page.viewportSize()!;
  const before = await gameState<{ x: number; y: number }>(page, 'g.state.players[0].pos');
  const cdp = await page.context().newCDPSession(page);
  const x = 90;
  const y = vp.height - 140;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + i * 10, y }] });
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(500);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const after = await gameState<{ x: number; y: number }>(page, 'g.state.players[0].pos');
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(8);
  expect(errors).toEqual([]);
});
