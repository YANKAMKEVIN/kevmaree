import { expect, test, type Page } from '@playwright/test';
import { gameState, trackErrors } from './helpers';

/**
 * Grille du top 10 mobile, mesurée sur Pixel 7 debout : un seul gros bouton d'accueil sous le
 * pouce, au plus deux touchers avant de jouer, premier lancer de grappin guidé par une main
 * fantôme et fait en moins de 10 s, textes lisibles (4,5:1) et cibles d'au moins 44 px.
 * Le bouton d'accueil est une planche peinte en orange gilet : « Larguer les amarres ».
 * La CI est plus lente que la machine locale : on attend toujours la fin des animations d'entrée
 * (écran stable, boutons visibles et immobiles) avant de mesurer ou de toucher.
 */

/** Attend la fin des animations d'entrée de l'élément et qu'il ne bouge plus d'une image à l'autre. */
async function settled(page: Page, sel: string): Promise<void> {
  await expect(page.locator(sel).first()).toBeVisible();
  // Animations finies de l'élément ou de ses ancêtres (entrée de l'écran, du bloc titre…).
  await page.waitForFunction((s) => {
    const el = document.querySelector(s);
    if (!el) return false;
    return document.getAnimations().every((a) => {
      const target = (a.effect as KeyframeEffect | null)?.target;
      const moves = !!target && target.contains(el);
      return !moves || a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity;
    });
  }, sel);
  let last = '';
  await expect
    .poll(async () => {
      const b = await page.locator(sel).first().boundingBox();
      const now = JSON.stringify(b);
      const same = now === last;
      last = now;
      return same;
    }, { intervals: [100, 100, 150, 200] })
    .toBe(true);
}

/** Textes visibles sous `scope` dont le contraste (alpha composé sur le fond réel) est sous 4,5:1. */
async function lowContrast(page: Page, scope: string): Promise<string[]> {
  return page.evaluate((sc) => {
    const parse = (s: string): number[] => {
      const m = s.match(/[\d.]+/g) ?? ['0', '0', '0', '0'];
      return [+m[0]!, +m[1]!, +m[2]!, m[3] === undefined ? 1 : +m[3]];
    };
    const lum = (c: number[]): number => {
      const f = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
    };
    // Fond : couleurs (ou dernier arrêt d'un dégradé, le papier) des ancêtres, sur l'océan par défaut.
    const bgOf = (e: Element): number[] => {
      const layers: number[][] = [];
      for (let n: Element | null = e; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        let c = parse(cs.backgroundColor);
        if (c[3] === 0 && cs.backgroundImage.includes('gradient')) {
          const all = cs.backgroundImage.match(/rgba?\([^)]*\)/g);
          if (all) c = parse(all[all.length - 1]!);
        }
        if (c[3]! > 0) layers.push(c);
        if (c[3]! >= 1) break;
      }
      let base = [11, 57, 84];
      for (let i = layers.length - 1; i >= 0; i--) {
        const l = layers[i]!;
        base = base.map((v, k) => v * (1 - l[3]!) + l[k]! * l[3]!);
      }
      return base;
    };
    const bad: string[] = [];
    for (const e of document.querySelectorAll(`${sc} *`)) {
      if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      const st = getComputedStyle(e);
      if (e.getBoundingClientRect().width === 0 || st.visibility === 'hidden') continue;
      let op = 1;
      for (let n: Element | null = e; n; n = n.parentElement) op *= Number(getComputedStyle(n).opacity);
      if (op < 0.05) continue;
      const fg = parse(st.color);
      const bg = bgOf(e);
      const a = fg[3]! * op;
      const eff = fg.slice(0, 3).map((v, k) => v * a + bg[k]! * (1 - a));
      const [hi, lo] = [lum(eff), lum(bg)].sort((x, y) => y - x) as [number, number];
      const ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio < 4.5) bad.push(`${e.className || e.tagName} « ${e.textContent!.trim().slice(0, 30)} » ${ratio.toFixed(2)}:1`);
    }
    return bad;
  }, scope);
}

/** Boutons visibles de moins de 44 × 44 px. */
async function smallTargets(page: Page, sel: string): Promise<string[]> {
  return page.locator(sel).evaluateAll((els) =>
    els
      .map((e) => [e, e.getBoundingClientRect()] as const)
      .filter(([e, r]) => r.width > 0 && getComputedStyle(e).visibility !== 'hidden' && (r.width < 44 || r.height < 44))
      .map(([e, r]) => `${e.className} ${Math.round(r.width)}×${Math.round(r.height)}`),
  );
}

/** Touche le centre d'un élément déjà immobile (sans les attentes d'actionnabilité de `tap`). */
async function touch(page: Page, sel: string): Promise<void> {
  const b = (await page.locator(sel).first().boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
}

test('grille : premier grappin en moins de 10 s, en un toucher, sans rien d’autre que le joueur', async ({ page }) => {
  const errors = trackErrors(page);
  const t0 = Date.now();
  await page.goto('/');
  await settled(page, '.screen-title .btn.primary');
  await touch(page, '.screen-title .btn.primary');
  await expect(page.locator('.guide-hand')).toBeVisible();
  await settled(page, '.tb-hook');
  await touch(page, '.tb-hook');
  await expect.poll(() => gameState<boolean>(page, 'g.profile.guideDone'), { timeout: 3000 }).toBe(true);
  const elapsed = Date.now() - t0;
  test.info().annotations.push({ type: 'premier geste', description: `${(elapsed / 1000).toFixed(1)} s` });
  expect(elapsed, `premier geste en ${(elapsed / 1000).toFixed(1)} s`).toBeLessThan(10_000);
  expect(errors).toEqual([]);
});

test('grille : un gros bouton sous le pouce, un seul toucher, main fantôme puis disparue, contrastes et cibles', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await settled(page, '.screen-title .btn.primary');
  const h = page.viewportSize()!.height;

  // Accueil : un seul bouton d'action, au moins 240 × 52, centré entre 72 et 79 % de la hauteur.
  await expect(page.locator('.screen-title .btn.primary')).toHaveCount(1);
  const go = (await page.locator('.screen-title .btn.primary').boundingBox())!;
  const centre = (go.y + go.height / 2) / h;
  expect(go.width, 'largeur du bouton principal').toBeGreaterThanOrEqual(240);
  expect(go.height, 'hauteur du bouton principal').toBeGreaterThanOrEqual(52);
  expect(centre, 'centre du bouton principal (part de la hauteur)').toBeGreaterThanOrEqual(0.72);
  expect(centre).toBeLessThanOrEqual(0.79);
  const others = await page.locator('.screen-title button:not(.primary)').evaluateAll((els) => els.map((e) => e.classList.contains('ghost')));
  expect(others.length).toBeGreaterThan(0);
  expect(others.every(Boolean), 'les autres boutons de l’accueil sont discrets').toBe(true);
  expect(await lowContrast(page, '.screen-title')).toEqual([]);
  // Lettres à l'encre sur l'orange gilet de la planche principale (couleurs réellement appliquées).
  const ratio = await page.locator('.screen-title .btn.primary').evaluate((e) => {
    const rgb = (s: string): number[] => (s.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const f = (x: number): number => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4);
    const lum = (c: number[]): number => 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
    const st = getComputedStyle(e);
    const [hi, lo] = [lum(rgb(st.color)), lum(rgb(st.backgroundColor))].sort((x, y) => y - x) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
  });
  expect(ratio, 'encre sur l’orange gilet').toBeGreaterThanOrEqual(4.5);
  expect(await page.locator('.screen-title .btn.primary').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(244, 122, 32)');
  expect(await smallTargets(page, '.screen-title button')).toEqual([]);

  // Le choix « seul ou à deux » reste à portée, discret, et lisible au doigt.
  await touch(page, '.screen-title [data-act=new]');
  await settled(page, '.screen-modes:not(.leaving) [data-act=solo]');
  expect(await smallTargets(page, '.screen-modes button')).toEqual([]);
  expect(await lowContrast(page, '.screen-modes')).toEqual([]);
  await touch(page, '.screen-modes:not(.leaving) [data-act=back]');
  await settled(page, '.screen-title:not(.leaving) .btn.primary');

  // Un seul toucher avant de jouer : « Larguer les amarres » lance la partie seul, avec Maëlle.
  let taps = 0;
  await touch(page, '.screen-title:not(.leaving) .btn.primary');
  taps++;
  await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
  expect(await gameState<boolean>(page, 'g.state.players[1].ai')).toBe(true);
  expect(taps).toBe(1);

  // La main fantôme tapote le bouton Grappin, éclairé ; elle ne prend aucun toucher.
  await expect(page.locator('.guide-hand')).toBeVisible();
  await expect(page.locator('.guide')).toHaveCSS('pointer-events', 'none');
  await expect(page.locator('.guide-spot')).toBeVisible();
  await settled(page, '.tb-hook');
  const btn = (await page.locator('.tb-hook').boundingBox())!;
  const spot = (await page.locator('.guide-spot').boundingBox())!;
  expect(Math.abs(spot.x + spot.width / 2 - (btn.x + btn.width / 2))).toBeLessThan(2);
  expect(Math.abs(spot.y + spot.height / 2 - (btn.y + btn.height / 2))).toBeLessThan(2);
  expect(await smallTargets(page, '.touch.visible button')).toEqual([]);
  // Le HUD apparaît en fondu (0,4 s) : mesurer pendant le fondu compterait un texte à demi transparent.
  await expect(page.locator('.hud')).toHaveCSS('opacity', '1');
  expect(await lowContrast(page, '.hud')).toEqual([]);
  expect(await lowContrast(page, '.touch')).toEqual([]);
  expect(await lowContrast(page, '.guide')).toEqual([]);

  // Premier geste « à travers » la main : un toucher bref là où se pose le doigt de la main.
  const tip = await page.locator('.guide-hand').evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.left + (29 / 64) * r.width, y: r.top + (7 / 64) * r.height };
  });
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.tb-hook') !== null, tip);
  expect(hit, 'sous le doigt de la main, c’est le bouton Grappin qui reçoit le toucher').toBe(true);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tip] });
  await page.waitForTimeout(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => gameState<boolean>(page, 'g.profile.guideDone'), { timeout: 3000 }).toBe(true);
  await expect(page.locator('.guide')).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kevmaree.profil') ?? '{}').guideDone)).toBe(true);

  // Au retour, plus de main : le geste est appris.
  await page.reload();
  await settled(page, '.screen-title .btn.primary');
  await touch(page, '.screen-title .btn.primary');
  await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
  await page.waitForTimeout(300);
  await expect(page.locator('.guide')).toBeHidden();
  expect(errors).toEqual([]);
});

test('grille : fin de traversée en file, échec court qui se relance en un toucher', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await settled(page, '.screen-title .btn.primary');
  await page.evaluate(() => {
    const g = (window as unknown as { __kevmaree: { newGame(c: boolean, s: number): void; state: { mode: string; loseReason: string }; menus: { end(s: unknown): void } } }).__kevmaree;
    g.newGame(false, 5);
    g.state.mode = 'lost';
    g.state.loseReason = 'lose.downed';
    g.menus.end(g.state);
  });
  await settled(page, '.end-next');
  // Les éléments arrivent toutes les 300 ms, la prochaine étape en dernier.
  const delays = await page.locator('.end-box > *').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).animationDelay)));
  const next = await page.locator('.end-next').evaluate((e) => parseFloat(getComputedStyle(e).animationDelay));
  expect(next).toBe(Math.max(...delays));
  expect([...new Set(delays)].sort()).toEqual([0, 0.3, 0.6, 0.9, 1.2]);
  await expect(page.locator('.end-line')).toHaveText('Personne n’est venu relever le naufragé à temps.');
  await expect(page.locator('.stat')).toHaveCount(3);
  await expect(page.locator('.screen-end .btn.primary')).toHaveText('Retenter la traversée');
  expect(await lowContrast(page, '.end-box')).toEqual([]);
  expect(await smallTargets(page, '.screen-end button')).toEqual([]);
  await touch(page, '.screen-end [data-act=retry]');
  await expect.poll(() => gameState<string>(page, 'g.phase')).toBe('playing');
  expect(errors).toEqual([]);
});

test('grille : au doigt, réglages et carte n’ont aucune cible sous 44 px', async ({ page }) => {
  await page.goto('/');
  await settled(page, '.screen-title .btn.primary');
  await touch(page, '.screen-title [data-act=options]');
  await settled(page, '.screen-options [data-act=back]');
  expect(await smallTargets(page, '.screen-options button, .screen-options input')).toEqual([]);
  await page.evaluate(() => {
    type G = { newGame(c: boolean, s: number): void; togglePause(): void; state: { islands: { discovered: boolean }[]; raft: { tiles: Record<string, { station: unknown }> } }; menus: { map(s: unknown): void } };
    const g = (window as unknown as { __kevmaree: G }).__kevmaree;
    g.newGame(false, 3);
    for (const i of g.state.islands) i.discovered = true;
    g.state.raft.tiles['1,0']!.station = { kind: 'voile', timer: 0, ready: 0, cooking: 0, caught: [] };
    g.togglePause();
    g.menus.map(g.state);
  });
  await settled(page, '.screen-map [data-course]');
  expect(await smallTargets(page, '.screen-map button')).toEqual([]);
});
