import { expect, test } from '@playwright/test';
import { BIG_RAFT, CALM_DAY, canvasDigest, canvasOnly, frozenFrame, gameState, NIGHT_STORM, waitTitle } from './helpers';

/**
 * Comparaison du canvas du jeu lui-même (mer, radeau, naufragés, île, météo, nuit).
 * L'image est figée et reproductible : graine fixe, instant fixe, hasard visuel fixé, boucle arrêtée.
 * Tolérance faible (300 pixels sur 921 600, écart de teinte de 20 %) : assez pour l'anticrénelage, trop peu pour
 * qu'un naufragé, un débris ou une goutte de couleur manquent sans qu'on le voie.
 * Mettre à jour après un changement voulu du rendu : `npx playwright test visual.canvas --update-snapshots`.
 */
const CANVAS_SHOT = { maxDiffPixels: 300, animations: 'disabled' } as const;

/** Accoste la première île (révélée puis rejointe par le radeau), en plein jour, temps clair. */
const ISLAND = `
  const isl = s.islands[0];
  isl.discovered = true;
  s.raft.world.x = isl.pos.x; s.raft.world.y = isl.pos.y;
  g.dockNearby();
  s.dayTime = 0.45;
  s.weather.kind = 'calme'; s.weather.prev = 'calme'; s.weather.blend = 1; s.weather.wind = 0.2;
`;

test.describe('canvas du jeu, image figée', () => {
  test.beforeEach(async ({ page }) => {
    await waitTitle(page);
    await canvasOnly(page);
  });

  test('en mer, de jour : radeau de départ et naufragée', async ({ page }) => {
    await frozenFrame(page, { seed: 4242, tweak: CALM_DAY });
    await expect(page.locator('canvas.game')).toHaveScreenshot('mer-jour.png', CANVAS_SHOT);
  });

  test('en mer, nuit d’orage à deux : pluie, vent, obscurité et halos', async ({ page }) => {
    await frozenFrame(page, { seed: 77, coop: true, tweak: NIGHT_STORM });
    await expect(page.locator('canvas.game')).toHaveScreenshot('mer-nuit-orage.png', CANVAS_SHOT);
  });

  test('grand radeau, nuit d’orage : lanternes, brasero, dégâts et stations', async ({ page }) => {
    await frozenFrame(page, { seed: 77, coop: true, tweak: BIG_RAFT + NIGHT_STORM });
    expect(await gameState<number>(page, 'Object.keys(g.state.raft.tiles).length')).toBe(33);
    await expect(page.locator('canvas.game')).toHaveScreenshot('grand-radeau-nuit.png', CANVAS_SHOT);
  });

  test('sur l’île des palmes', async ({ page }) => {
    await frozenFrame(page, { seed: 4242, tweak: ISLAND });
    expect(await gameState<string>(page, 'g.state.mode')).toBe('island');
    await expect(page.locator('canvas.game')).toHaveScreenshot('ile.png', CANVAS_SHOT);
  });

  test('l’image figée est identique d’une fois sur l’autre, et la boucle reprend ensuite', async ({ page }) => {
    await frozenFrame(page, { seed: 77, coop: true, tweak: NIGHT_STORM });
    const a = await canvasDigest(page);
    await page.waitForTimeout(300); // la boucle tourne mais ne redessine pas
    expect(await canvasDigest(page)).toEqual(a);
    await frozenFrame(page, { seed: 77, coop: true, tweak: NIGHT_STORM });
    expect(await canvasDigest(page)).toEqual(a);
    // Une image vide ou unie passerait la comparaison : on exige une vraie scène.
    expect(a.colors).toBeGreaterThan(200);
    // Autre instant : autre image (les vagues bougent).
    await frozenFrame(page, { seed: 77, coop: true, time: 4, tweak: NIGHT_STORM });
    expect((await canvasDigest(page)).hash).not.toBe(a.hash);
    await page.evaluate(() => (window as unknown as { __kevmaree: { unfreeze(): void } }).__kevmaree.unfreeze());
    const t0 = await gameState<number>(page, 'g.state.time');
    await expect.poll(() => gameState<number>(page, 'g.state.time')).toBeGreaterThan(t0 + 0.2);
    await expect.poll(async () => (await canvasDigest(page)).hash).not.toBe(a.hash);
  });
});
