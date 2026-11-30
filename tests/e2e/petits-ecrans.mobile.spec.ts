import { expect, test, type Page } from '@playwright/test';
import { trackErrors, waitTitle } from './helpers';

/**
 * Petits téléphones, en portrait et en paysage : rien ne cache les naufragés ni le radeau, et le
 * bouton pause (44 px) ne recouvre ni la barre du jour ni un bouton tactile.
 * Avant : en 320 × 568 l'inventaire recouvrait les naufragés et le bas du radeau ; en portrait le
 * bouton pause cachait les fragments du phare ; en paysage bas il recouvrait le bouton Manger.
 */
const SIZES = [
  [320, 568],
  [360, 640],
  [375, 667],
  [412, 915],
  [568, 320],
  [640, 360],
  [915, 412],
] as const;

type Box = { l: number; t: number; r: number; b: number };

async function layout(page: Page): Promise<{ pause: Box; others: [string, Box][]; inv: Box; players: { x: number; y: number }[]; raft: Box; w: number; h: number }> {
  return page.evaluate(() => {
    const box = (e: Element): { l: number; t: number; r: number; b: number } => {
      const q = e.getBoundingClientRect();
      return { l: q.left, t: q.top, r: q.right, b: q.bottom };
    };
    type R = { toScreen(x: number, y: number): [number, number] };
    const g = (window as unknown as { __kevmaree: { renderer: R; state: { players: { pos: { x: number; y: number } }[]; raft: { tiles: Record<string, unknown> } } } }).__kevmaree;
    const R = g.renderer;
    const others: [string, { l: number; t: number; r: number; b: number }][] = [];
    for (const sel of ['.pcard.p0', '.pcard.p1', '.hud-top', '.hud-inv', '.tb-action', '.tb-hook', '.tb-eat', '.tb-build']) others.push([sel, box(document.querySelector(sel)!)]);
    let l = Infinity;
    let t = Infinity;
    let r = -Infinity;
    let b = -Infinity;
    for (const k of Object.keys(g.state.raft.tiles)) {
      const [i, j] = k.split(',').map(Number) as [number, number];
      const [x0, y0] = R.toScreen(i * 64 - 32, j * 64 - 32);
      const [x1, y1] = R.toScreen(i * 64 + 32, j * 64 + 32);
      l = Math.min(l, x0);
      t = Math.min(t, y0);
      r = Math.max(r, x1);
      b = Math.max(b, y1);
    }
    return {
      pause: box(document.querySelector('.tb-pause')!),
      others,
      inv: box(document.querySelector('.hud-inv')!),
      players: g.state.players.map((p) => {
        const [x, y] = R.toScreen(p.pos.x, p.pos.y);
        return { x, y };
      }),
      raft: { l, t, r, b },
      w: innerWidth,
      h: innerHeight,
    };
  });
}

const overlap = (a: Box, b: Box): boolean => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

for (const [w, h] of SIZES) {
  test.describe(`téléphone ${w} × ${h}`, () => {
    test.use({ viewport: { width: w, height: h } });

    test('naufragés et radeau visibles, bouton pause à part et assez grand', async ({ page }) => {
      const errors = trackErrors(page);
      await waitTitle(page);
      await page.evaluate(() => (window as unknown as { __kevmaree: { newGame(c: boolean, s: number): void } }).__kevmaree.newGame(false, 4242));
      await expect(page.locator('.touch.visible')).toBeVisible();
      // Laisse la caméra se poser (elle suit le duo en douceur).
      await page.waitForTimeout(1200);
      const L = await layout(page);
      expect(L.pause.r - L.pause.l).toBeGreaterThanOrEqual(44);
      expect(L.pause.b - L.pause.t).toBeGreaterThanOrEqual(44);
      expect(L.pause.l).toBeGreaterThanOrEqual(0);
      expect(L.pause.r).toBeLessThanOrEqual(L.w);
      for (const [sel, b] of L.others) expect(overlap(L.pause, b), `le bouton pause recouvre ${sel}`).toBe(false);
      // Un naufragé fait ~20 px de rayon à l'écran : marge comprise, il reste hors de l'inventaire et du HUD.
      for (const p of L.players) {
        expect(overlap({ l: p.x - 14, t: p.y - 14, r: p.x + 14, b: p.y + 14 }, L.inv), 'inventaire sur un naufragé').toBe(false);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(L.h);
      }
      expect(overlap(L.raft, L.inv), 'inventaire sur le radeau').toBe(false);
      // La pause s'ouvre bien au doigt, à l'endroit où le bouton est dessiné.
      await page.tap('.tb-pause');
      await expect(page.locator('[data-screen=pause]')).toBeVisible();
      expect(errors).toEqual([]);
    });
  });
}
