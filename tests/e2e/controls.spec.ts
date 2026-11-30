import { expect, test, type Page } from '@playwright/test';
import { gameState, trackErrors, waitTitle } from './helpers';

/**
 * Pause et menus au clavier et à la manette (manette simulée : navigator.getGamepads remplacé).
 * Bugs couverts : Échap ne refermait jamais la pause (le même appui la refermait puis la rouvrait),
 * Start ne mettait en pause qu'une fois sur deux, Échap dans les options de la pause relançait la partie.
 */

type Pad = { connected: boolean; axes: number[]; buttons: { pressed: boolean; value: number }[] };

async function fakePads(page: Page, count = 1): Promise<void> {
  await page.addInitScript((n) => {
    const mk = (i: number) => ({ id: `manette ${i}`, index: i, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
    const pads = Array.from({ length: n }, (_, i) => mk(i));
    (window as unknown as { __pads: unknown[] }).__pads = pads;
    navigator.getGamepads = () => [pads[0] ?? null, pads[1] ?? null, null, null] as never;
  }, count);
}

async function setButton(page: Page, pad: number, button: number, on: boolean): Promise<void> {
  await page.evaluate(([p, b, v]) => {
    (window as unknown as { __pads: Pad[] }).__pads[p as number]!.buttons[b as number]!.pressed = v as boolean;
  }, [pad, button, on] as const);
}

async function setAxis(page: Page, pad: number, axis: number, v: number): Promise<void> {
  await page.evaluate(([p, a, x]) => {
    (window as unknown as { __pads: Pad[] }).__pads[p]!.axes[a] = x;
  }, [pad, axis, v] as const);
}

/** Attend `n` images affichées (la manette n'est lue qu'une fois par image, même sur une machine chargée). */
async function frames(page: Page, n: number): Promise<void> {
  await page.evaluate(
    (k) =>
      new Promise<void>((done) => {
        let left = k;
        const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
    n,
  );
}

/** Appui bref (au moins trois images, ou `ms`), puis relâché pendant trois images. */
async function press(page: Page, button: number, pad = 0, ms = 0): Promise<void> {
  await setButton(page, pad, button, true);
  await frames(page, 3);
  if (ms) await page.waitForTimeout(ms);
  await setButton(page, pad, button, false);
  await frames(page, 3);
}

const phase = (page: Page) => gameState<string>(page, 'g.phase');
const screen = (page: Page) => gameState<string>(page, 'g.menus.name');

async function soloGame(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as { __kevmaree: { newGame(c: boolean, s: number): void } }).__kevmaree.newGame(false, 7));
  await expect.poll(() => phase(page)).toBe('playing');
}

test.describe('pause et menus au clavier', () => {
  test('Échap ouvre puis referme la pause, plusieurs fois de suite', async ({ page }) => {
    const errors = trackErrors(page);
    await waitTitle(page);
    await soloGame(page);
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Escape');
      await expect.poll(() => phase(page)).toBe('paused');
      await expect(page.locator('[data-screen=pause]:not(.leaving)')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect.poll(() => phase(page)).toBe('playing');
      await page.waitForTimeout(150);
      expect(await phase(page)).toBe('playing');
    }
    expect(errors).toEqual([]);
  });

  test('P referme aussi la pause ; Échap maintenu ne fait pas clignoter le menu', async ({ page }) => {
    await waitTitle(page);
    await soloGame(page);
    await page.keyboard.press('KeyP');
    await expect.poll(() => phase(page)).toBe('paused');
    await page.keyboard.press('KeyP');
    await expect.poll(() => phase(page)).toBe('playing');
    await page.waitForTimeout(100); // quelques images de jeu avant le prochain appui (rythme humain)
    // Échap enfoncé avec répétition automatique du clavier : la pause s'ouvre et reste ouverte.
    await page.keyboard.down('Escape');
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(40);
      await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', repeat: true })));
    }
    await page.keyboard.up('Escape');
    await page.waitForTimeout(150);
    expect(await phase(page)).toBe('paused');
  });

  test('Échap dans les options de la pause revient à la pause, sans relancer la partie', async ({ page }) => {
    await waitTitle(page);
    await soloGame(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-screen=pause]:not(.leaving)')).toBeVisible();
    await page.click('[data-act=options]');
    await expect(page.locator('[data-screen=options]:not(.leaving)')).toBeVisible();
    const t0 = await gameState<number>(page, 'g.state.time');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-screen=pause]:not(.leaving)')).toBeVisible();
    await page.waitForTimeout(200);
    expect(await phase(page)).toBe('paused');
    expect(await gameState<number>(page, 'g.state.time')).toBe(t0);
  });

  test('Entrée sur « Reprendre » ne déclenche pas d’action en jeu', async ({ page }) => {
    await waitTitle(page);
    await soloGame(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-screen=pause]:not(.leaving)')).toBeVisible();
    await expect(page.locator('[data-act=resume]')).toBeFocused();
    // Entrée enfoncée valide le bouton ; tant qu'elle reste enfoncée, le jeu ne doit pas la lire comme un appui.
    await page.keyboard.down('Enter');
    await expect.poll(() => phase(page)).toBe('playing');
    await page.waitForTimeout(100);
    expect(await gameState<boolean>(page, 'g.input.intents()[0].action')).toBe(false);
    await page.keyboard.up('Enter');
  });
});

test.describe('à la manette', () => {
  test('on traverse les menus et on joue entièrement à la manette', async ({ page }) => {
    const errors = trackErrors(page);
    await fakePads(page);
    await waitTitle(page);
    await expect(page.locator('[data-act=new]')).toBeFocused();
    await press(page, 0); // A : Nouvelle partie
    await expect(page.locator('[data-screen=modes]')).toBeVisible();
    await expect(page.locator('[data-act=solo]')).toBeFocused();
    await press(page, 0); // A : Solo
    await expect.poll(() => phase(page)).toBe('playing');
    expect(await gameState<string>(page, 'g.input.lastDevice')).toBe('pad');
    const before = await gameState<{ x: number }>(page, 'g.state.players[0].pos');
    await setAxis(page, 0, 0, 1);
    await expect.poll(() => gameState<number>(page, 'g.state.players[0].pos.x')).toBeGreaterThan(before.x + 20);
    await setAxis(page, 0, 0, 0);
    await press(page, 1); // B : menu de construction
    await expect(page.locator('.build-panel.p0.open .bp-keys')).toContainText('B');
    await expect(page.locator('.build-panel.p0.open .bp-keys')).toContainText('A');
    await press(page, 3); // Y : fermer
    await expect.poll(() => gameState<number | null>(page, 'g.state.players[0].buildSel')).toBeNull();
    await setButton(page, 0, 7, true); // gâchette droite : lancer le grappin
    await expect.poll(() => gameState<boolean>(page, '!!g.state.players[0].hook || g.state.players[0].hookCharge > 0')).toBe(true);
    await setButton(page, 0, 7, false);
    expect(errors).toEqual([]);
  });

  test('Start met en pause et reprend à chaque appui, même maintenu', async ({ page }) => {
    await fakePads(page);
    await waitTitle(page);
    await soloGame(page);
    for (let i = 0; i < 3; i++) {
      await press(page, 9);
      await expect.poll(() => phase(page)).toBe('paused');
      await press(page, 9, 0, 500); // maintenu une demi-seconde : une seule bascule
      await expect.poll(() => phase(page)).toBe('playing');
    }
    await press(page, 9);
    await expect.poll(() => phase(page)).toBe('paused');
    await press(page, 1); // B : retour = reprendre
    await expect.poll(() => phase(page)).toBe('playing');
  });

  test('dans la pause, la croix descend jusqu’aux options et A les ouvre ; B revient', async ({ page }) => {
    await fakePads(page);
    await waitTitle(page);
    await soloGame(page);
    await press(page, 9);
    await expect(page.locator('[data-act=resume]')).toBeFocused();
    await press(page, 13);
    await press(page, 13);
    await expect(page.locator('[data-act=options]')).toBeFocused();
    await press(page, 0);
    await expect(page.locator('[data-screen=options]:not(.leaving)')).toBeVisible();
    await press(page, 1);
    await expect(page.locator('[data-screen=pause]:not(.leaving)')).toBeVisible();
    expect(await screen(page)).toBe('pause');
    expect(await phase(page)).toBe('paused');
  });

  test('coop à deux manettes : chacune pilote son naufragé', async ({ page }) => {
    await fakePads(page, 2);
    await waitTitle(page);
    await page.evaluate(() => (window as unknown as { __kevmaree: { newGame(c: boolean, s: number): void } }).__kevmaree.newGame(true, 9));
    await expect.poll(() => phase(page)).toBe('playing');
    const a = await gameState<{ x: number; y: number }>(page, 'g.state.players[0].pos');
    const b = await gameState<{ x: number; y: number }>(page, 'g.state.players[1].pos');
    await setAxis(page, 1, 1, 1);
    await expect.poll(() => gameState<number>(page, 'g.state.players[1].pos.y')).toBeGreaterThan(b.y + 20);
    await setAxis(page, 1, 1, 0);
    expect(await gameState<{ x: number; y: number }>(page, 'g.state.players[0].pos')).toEqual(a);
  });
});
