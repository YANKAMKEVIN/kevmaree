// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../src/i18n/fr';
import { migrateProfile, PROFILE_KEY } from '../../src/save/profile';
import { MemoryStore } from '../../src/save/save';
import { createGame } from '../../src/sim/world';
import { GuideOverlay } from '../../src/ui/guide';
import { Menus, type MenuActions } from '../../src/ui/menus';
import { DEFAULT_SETTINGS } from '../../src/ui/settings';

let root: HTMLElement;
const opened: Menus[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '';
  root = document.createElement('div');
  document.body.appendChild(root);
});
afterEach(() => {
  for (const m of opened.splice(0)) m.close();
  vi.useRealTimers();
});

function menus(): Menus {
  const names = ['continueGame', 'newGame', 'resume', 'saveQuit', 'setCourse', 'dockNearby', 'closeMap', 'settingsChanged', 'toTitle', 'sound'];
  const m = new Menus(root, Object.fromEntries(names.map((n) => [n, vi.fn()])) as unknown as MenuActions, { ...DEFAULT_SETTINGS });
  opened.push(m);
  return m;
}

describe('accueil à un seul gros bouton', () => {
  it('nouveau joueur : « Larguer les amarres » est le seul bouton d’action, le reste est discret', () => {
    const m = menus();
    m.title();
    const primary = root.querySelectorAll('.screen-title .btn.primary');
    expect(primary).toHaveLength(1);
    expect(primary[0]!.textContent).toBe(t('menu.play'));
    expect(primary[0]!.classList.contains('big')).toBe(true);
    expect((primary[0] as HTMLElement).dataset.act).toBe('play');
    const others = [...root.querySelectorAll('.screen-title .menu-sub .btn')];
    expect(others.map((b) => (b as HTMLElement).dataset.act)).toEqual(['new', 'controls', 'options', 'credits']);
    expect(others[0]!.textContent).toBe(t('menu.modes'));
    expect(others.every((b) => b.classList.contains('ghost'))).toBe(true);
  });

  it('partie en cours : « Continuer » devient le gros bouton, « Nouvelle partie » passe en discret', () => {
    const m = menus();
    m.hasSave = true;
    m.title();
    const primary = root.querySelector<HTMLElement>('.screen-title .btn.primary')!;
    expect(primary.dataset.act).toBe('continue');
    expect(root.querySelector('.menu-sub [data-act=new]')!.classList.contains('ghost')).toBe(true);
  });
});

describe('fin de traversée', () => {
  it('victoire : titre varié, performance, prochaine récompense en dernier, « Nouvelle traversée »', () => {
    const m = menus();
    const s = createGame(9, false);
    s.mode = 'won';
    s.time = 700;
    m.end(s, { record: true, best: 700, wins: 1 });
    const items = [...root.querySelectorAll<HTMLElement>('.end-box > *')];
    const delays = items.map((e) => Number(e.style.getPropertyValue('--i')));
    expect(Math.max(...delays)).toBe(Number(root.querySelector<HTMLElement>('.end-next')!.style.getPropertyValue('--i')));
    expect(new Set(delays).size).toBe(items.length);
    expect(root.querySelector('.end-next')!.textContent).toContain('Nouveau record');
    expect(root.querySelector('[data-act=retry]')!.textContent).toBe(t('menu.again'));
    expect(root.querySelectorAll('.stat').length).toBe(7);
  });

  it('échec : court, dit pourquoi, se relance en un toucher (pas de « Revanche »)', () => {
    const m = menus();
    const s = createGame(9, false);
    s.mode = 'lost';
    s.loseReason = 'lose.downed';
    m.end(s);
    expect(root.querySelector('.end-line')!.textContent).toBe(t('lose.downed'));
    expect(root.querySelectorAll('.stat').length).toBe(3);
    expect(root.querySelector('[data-act=retry]')!.textContent).toBe(t('menu.retry'));
    expect(root.textContent).not.toContain('Revanche');
    expect(root.querySelector('.end-next')!.textContent).toContain('Prochain cap');
  });
});

describe('main fantôme', () => {
  function touchButtons(): HTMLElement {
    const touch = document.createElement('div');
    touch.className = 'touch visible';
    touch.innerHTML = '<button class="tb tb-hook"></button>';
    root.appendChild(touch);
    const btn = touch.querySelector<HTMLElement>('.tb-hook')!;
    btn.getBoundingClientRect = () => ({ left: 200, top: 600, width: 66, height: 66, right: 266, bottom: 666, x: 200, y: 600, toJSON: () => ({}) });
    return btn;
  }

  it('montre la main sur Grappin, ne prend aucun toucher, puis disparaît pour de bon au premier lancer', () => {
    touchButtons();
    const store = new MemoryStore();
    const profile = migrateProfile(null, false);
    const g = new GuideOverlay(root, profile, store);
    const s = createGame(1, false);
    g.frame(s, true, true);
    expect(g.visible).toBe(true);
    expect(g.root.hidden).toBe(false);
    expect(g.root.classList.contains('on-button')).toBe(true);
    expect(root.querySelector<HTMLElement>('.guide-spot')!.style.left).toBe('186px');
    expect(root.querySelector('.guide-tip')!.textContent).toBe(t('guide.hook.touch'));
    g.frame(s, false, true);
    expect(g.root.hidden).toBe(true);
    s.players[0].hook = { pos: { x: 0, y: 0 }, dir: { x: 1, y: 0 }, range: 100, travelled: 0, phase: 'out', debrisId: null };
    g.frame(s, true, true);
    expect(g.root.hidden).toBe(true);
    expect(profile.guideDone).toBe(true);
    expect(JSON.parse(store.getItem(PROFILE_KEY)!).guideDone).toBe(true);
    s.players[0].hook = null;
    g.frame(s, true, true);
    expect(g.visible).toBe(false);
  });

  it('au clavier : une bulle avec la touche, sans main', () => {
    const g = new GuideOverlay(root, migrateProfile(null, false), new MemoryStore());
    g.frame(createGame(1, false), true, false);
    expect(g.root.classList.contains('on-button')).toBe(false);
    expect(root.querySelector<SVGElement>('.guide-hand')!.style.display).toBe('none');
    expect(root.querySelector('.guide-tip')!.textContent).toMatch(/Maintenez .+, puis relâchez/);
    g.place();
  });
});
