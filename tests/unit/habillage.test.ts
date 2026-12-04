// @vitest-environment happy-dom
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../src/i18n/fr';
import { createGame } from '../../src/sim/world';
import { cordeTransform, enseigne, PLANCHES_ENSEIGNE, TITRE_PEINT } from '../../src/ui/habillage/pieces';
import { Hud } from '../../src/ui/hud';
import { Menus, type MenuActions } from '../../src/ui/menus';
import { DEFAULT_SETTINGS } from '../../src/ui/settings';

/** happy-dom remplace `import.meta.url` : chemins depuis la racine du dépôt, comme `structure.test.ts`. */
const DIR = join('src', 'ui', 'habillage');
const sheets = readdirSync(DIR).filter((f) => f.endsWith('.css'));
const css = sheets.map((f) => readFileSync(join(DIR, f), 'utf8')).join('\n');

let root: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '';
  root = document.createElement('div');
  document.body.appendChild(root);
});

function menus(): Menus {
  const names = ['continueGame', 'newGame', 'resume', 'saveQuit', 'setCourse', 'dockNearby', 'closeMap', 'settingsChanged', 'toTitle', 'sound'];
  return new Menus(root, Object.fromEntries(names.map((n) => [n, vi.fn()])) as unknown as MenuActions, { ...DEFAULT_SETTINGS });
}

describe('identité « Bois flotté et cordages »', () => {
  it('le verbe du jeu remplace « Jouer »', () => {
    expect(t('menu.play')).toBe('Larguer les amarres');
    const m = menus();
    m.title();
    expect(root.querySelector('[data-act=play]')!.textContent).toBe('Larguer les amarres');
    expect(root.textContent).not.toContain('Jouer');
    m.close();
  });

  it('l’accueil est une enseigne pendue : deux amarres, trois planches, titre peint, devise sur sa planchette', () => {
    const m = menus();
    m.title();
    const sign = root.querySelector('.screen-title .enseigne')!;
    expect(sign.querySelectorAll('.amarre')).toHaveLength(2);
    expect(sign.querySelectorAll('.enseigne-bois .pl')).toHaveLength(PLANCHES_ENSEIGNE);
    expect(sign.querySelector('h1.logo')!.textContent).toBe(t('game.title'));
    expect(sign.querySelector('.logo-k')!.textContent).toBe('Kev');
    expect(sign.querySelector('.tagline')!.textContent).toBe(t('game.tagline'));
    // Cordes et planches sont du décor : rien pour les lecteurs d'écran, rien de focalisable.
    for (const deco of sign.querySelectorAll('.amarre, .pl')) expect(deco.getAttribute('aria-hidden')).toBe('true');
    expect(sign.querySelectorAll('button, [data-nav]')).toHaveLength(0);
    m.close();
  });

  it('`enseigne` assemble le balisage sans rien ajouter au texte', () => {
    const box = document.createElement('div');
    box.innerHTML = enseigne(TITRE_PEINT, 'Devise');
    expect(box.textContent!.replace(/\s+/g, ' ').trim()).toBe('Kevmarée Devise');
    expect(box.children).toHaveLength(1);
  });

  it('police de titre embarquée avec sa licence, sans CDN', () => {
    expect(css).toContain("font-family: 'Rubik Wet Paint'");
    const fonts = [...css.matchAll(/url\('\.\/(polices\/[^']+\.woff2)'\)/g)].map((m) => m[1]!);
    expect(fonts).toHaveLength(2);
    for (const f of fonts) expect(existsSync(join(DIR, f)), f).toBe(true);
    expect(readFileSync(join(DIR, 'polices', 'OFL-RubikWetPaint.txt'), 'utf8')).toContain('SIL Open Font License');
    expect(css).not.toMatch(/url\(\s*['"]?https?:/);
    expect(rule('.logo')).toContain('var(--titre)');
    expect(rule('.card h2')).toContain('var(--titre)');
  });

  it('le parcours Android vérifie les polices de l’habillage, pas celles d’avant', () => {
    const premiere = (jeton: string): string => new RegExp(`--${jeton}: '([^']+)'`).exec(css)![1]!;
    const liste = /const POLICES = \[(.+)\];/.exec(readFileSync(join('e2e', 'android.mjs'), 'utf8'))![1]!;
    const verifiees = [...liste.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
    expect(verifiees).toEqual([premiere('titre'), premiere('ui')]);
  });

  it('toutes les feuilles sont chargées par `src/styles.css`', () => {
    const index = readFileSync(join('src', 'styles.css'), 'utf8');
    for (const f of sheets) expect(index, f).toContain(`@import './ui/habillage/${f}';`);
  });

  it('mouvement signature : l’enseigne tangue, en transform seul, et s’arrête si l’on préfère moins de mouvement', () => {
    expect(rule('.enseigne')).toMatch(/animation: tangue [\d.]+s ease-in-out infinite alternate/);
    const frames = css.slice(css.indexOf('@keyframes tangue'), css.indexOf('}', css.indexOf('to {', css.indexOf('@keyframes tangue'))));
    expect(frames.match(/[a-z-]+(?=:)/g)).toEqual(['transform', 'transform']);
    const reduced = css.split('@media (prefers-reduced-motion: reduce)').slice(1).join('\n');
    expect(reduced).toMatch(/\.enseigne \{ animation: none; \}/);
    expect(reduced).toMatch(/\.guide-hand \{ animation: none;/);
  });

  it('composants interdits retirés : ni or, ni pastille, ni flou plein écran', () => {
    expect(css).not.toMatch(/--gold|#ffc857/i);
    expect(css).not.toMatch(/border-radius:\s*999px/);
    expect(css).not.toContain('backdrop-filter');
    expect(css).not.toMatch(/Fraunces/i);
  });

  it('cibles : planches d’au moins 48 px de haut', () => {
    expect(rule('.btn')).toContain('min-height: 48px');
    expect(rule('.menu-sub .btn')).toContain('min-height: 48px');
    expect(rule('.tb-pause')).toMatch(/width: 48px; height: 48px/);
  });
});

describe('jauges en corde', () => {
  it('la corde glisse hors de son logement, du côté où elle est nouée', () => {
    expect(cordeTransform(200, 'gauche')).toBe('translateX(0%)');
    expect(cordeTransform(100, 'gauche')).toBe('translateX(-50%)');
    expect(cordeTransform(0, 'gauche')).toBe('translateX(-100%)');
    expect(cordeTransform(50, 'droite')).toBe('translateX(75%)');
    expect(cordeTransform(200, 'droite')).toBe('translateX(0%)');
  });

  it('ne sort jamais de ses bornes', () => {
    expect(cordeTransform(-40, 'gauche')).toBe('translateX(-100%)');
    expect(cordeTransform(999, 'droite')).toBe('translateX(0%)');
  });

  it('HUD : Lio nouée à gauche, Maëlle à droite', () => {
    const hud = new Hud(root);
    const s = createGame(4, true);
    s.players[0].hunger = 40;
    s.players[1].thirst = 25;
    hud.update(s, true);
    expect(root.querySelector<HTMLElement>('.pcard.p0 .bar-hunger i')!.style.transform).toBe('translateX(-60%)');
    expect(root.querySelector<HTMLElement>('.pcard.p1 .bar-thirst i')!.style.transform).toBe('translateX(75%)');
  });
});

function rule(sel: string): string {
  const i = css.indexOf(`${sel} {`);
  if (i < 0) throw new Error(`règle introuvable : ${sel}`);
  return css.slice(i, css.indexOf('}', i));
}
