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

test('mobile : boutons tactiles, pause au doigt, pas de défilement horizontal et DPR plafonné', async ({ page }) => {
  const errors = trackErrors(page);
  await waitTitle(page);
  await page.tap('[data-act=new]');
  await page.tap('[data-act=solo]');
  await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');

  // Aucun débordement horizontal à la largeur d'un téléphone.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // Le canvas ne dépasse jamais 2 pixels physiques par pixel CSS (Pixel 7 : devicePixelRatio 2,625).
  const dpr = await page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('canvas.game')!;
    return { ratio: c.width / c.getBoundingClientRect().width, device: window.devicePixelRatio };
  });
  expect(dpr.device).toBeGreaterThan(2);
  expect(dpr.ratio).toBeLessThanOrEqual(2.01);

  // Maintenir le bouton grappin charge le lancer.
  const hook = page.locator('.tb-hook');
  const box = (await hook.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const pt = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] });
  await expect.poll(() => gameState<number>(page, 'g.state.players[0].hookCharge'), { timeout: 3000 }).toBeGreaterThan(0);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => gameState<number>(page, 'g.state.players[0].hookCharge')).toBe(0);

  // Le bouton construire ouvre le menu de construction.
  await page.tap('.tb-build');
  await expect.poll(() => gameState<number | null>(page, 'g.state.players[0].buildSel')).not.toBeNull();

  // Pause et reprise au doigt.
  await page.tap('.tb-pause');
  await expect(page.locator('[data-screen=pause]')).toBeVisible();
  expect(await gameState<string>(page, 'g.phase')).toBe('paused');
  await page.tap('[data-act=resume]');
  await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
  expect(errors).toEqual([]);
});

test('mobile : passer en arrière-plan met en pause et sauvegarde', async ({ page }) => {
  await waitTitle(page);
  await page.tap('[data-act=new]');
  await page.tap('[data-act=solo]');
  await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
  await page.evaluate(() => localStorage.removeItem('kevmaree.save'));
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await gameState<string>(page, 'g.phase')).toBe('paused');
  expect(await page.evaluate(() => !!localStorage.getItem('kevmaree.save'))).toBe(true);
  const t0 = await gameState<number>(page, 'g.state.time');
  await page.waitForTimeout(400);
  expect(await gameState<number>(page, 'g.state.time')).toBe(t0);
});

test('mobile : le menu de construction montre les boutons tactiles et ne cache pas les naufragés', async ({ page }) => {
  const errors = trackErrors(page);
  await waitTitle(page);
  await page.evaluate(() => (window as unknown as { __kevmaree: { newGame(c: boolean, s: number): void } }).__kevmaree.newGame(false, 4242));
  await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
  await page.tap('.tb-build');
  const keys = page.locator('.build-panel.p0.open .bp-keys');
  await expect(keys).toBeVisible();
  // Libellés des boutons à l'écran, pas des touches d'un clavier absent.
  await expect(keys).toContainText('Bâtir');
  await expect(keys).toContainText('Action');
  await expect(keys).toContainText('Manger');
  await page.waitForTimeout(400); // fin de l'animation d'ouverture
  const r = await page.evaluate(() => {
    type G = { state: { players: { pos: { x: number; y: number } }[] }; renderer: { toScreen(x: number, y: number): [number, number] } };
    const g = (window as unknown as { __kevmaree: G }).__kevmaree;
    const panel = document.querySelector('.build-panel.p0')!.getBoundingClientRect();
    const inv = document.querySelector('.hud-inv')!.getBoundingClientRect();
    return { panel: { top: panel.top, bottom: panel.bottom }, inv: inv.top, ys: g.state.players.map((p) => g.renderer.toScreen(p.pos.x, p.pos.y)[1]) };
  });
  // Les deux naufragés (rayon ~16 px) restent au-dessus du menu, qui ne chevauche pas l'inventaire.
  for (const y of r.ys) expect(y + 16).toBeLessThan(r.panel.top);
  expect(r.panel.bottom).toBeLessThanOrEqual(r.inv);
  expect(errors).toEqual([]);
});
