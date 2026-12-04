// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../src/i18n/fr';
import { runBot } from '../../src/ai/autoplay';
import { iconUrl, setAvailableIcons, esc, artStyle, hasArt } from '../../src/ui/dom';
import { buildKeyLabels, costHtml, Hud } from '../../src/ui/hud';
import { keyLabel } from '../../src/input/bindings';
import { Menus, type MenuActions } from '../../src/ui/menus';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../../src/ui/settings';
import { hasStation } from '../../src/sim/raft';
import { ITEM_IDS } from '../../src/sim/types';
import { createGame } from '../../src/sim/world';

function actions(): MenuActions & Record<string, ReturnType<typeof vi.fn>> {
  const names = ['continueGame', 'newGame', 'resume', 'saveQuit', 'setCourse', 'dockNearby', 'closeMap', 'settingsChanged', 'toTitle', 'sound'];
  return Object.fromEntries(names.map((n) => [n, vi.fn()])) as never;
}

function click(root: ParentNode, sel: string): void {
  const b = root.querySelector<HTMLElement>(sel);
  expect(b, sel).not.toBeNull();
  b!.click();
}

let root: HTMLElement;
/** Menus créés par les tests : leurs écouteurs clavier restent sur window, on les détache à la fin. */
const opened: Menus[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '';
  root = document.createElement('div');
  document.body.appendChild(root);
  localStorage.clear();
});
afterEach(() => {
  for (const m of opened.splice(0)) m.close();
  vi.useRealTimers();
});

describe('menus', () => {
  function menus(hasSave = false): { m: Menus; a: ReturnType<typeof actions>; s: Settings } {
    const a = actions();
    const s = { ...DEFAULT_SETTINGS };
    const m = new Menus(root, a, s);
    opened.push(m);
    m.hasSave = hasSave;
    return { m, a, s };
  }

  it('titre sans sauvegarde : « Larguer les amarres » lance tout de suite une partie seul, en un toucher', () => {
    const { m, a } = menus();
    m.title();
    click(root, '[data-act=play]');
    expect(a.newGame).toHaveBeenCalledWith(false);
    expect(a.newGame).toHaveBeenCalledTimes(1);
  });

  it('titre sans sauvegarde : pas de « Continuer », « Seul ou à deux » mène au choix du mode', () => {
    const { m, a } = menus();
    m.title();
    expect(m.name).toBe('title');
    expect(root.querySelector('[data-act=continue]')).toBeNull();
    click(root, '[data-act=new]');
    expect(m.name).toBe('modes');
    click(root, '[data-act=coop]');
    expect(a.newGame).toHaveBeenCalledWith(true);
    expect(a.sound).toHaveBeenCalledWith('ok');
  });

  it('titre avec sauvegarde : Continuer, et Nouvelle partie demande confirmation', () => {
    const { m, a } = menus(true);
    m.title();
    click(root, '[data-act=continue]');
    expect(a.continueGame).toHaveBeenCalled();
    m.title();
    click(root, '[data-act=new]');
    expect(m.name).toBe('confirm');
    click(root, '[data-act=no]');
    expect(m.name).toBe('title');
    click(root, '[data-act=new]');
    click(root, '[data-act=yes]');
    expect(m.name).toBe('modes');
    click(root, '[data-act=solo]');
    expect(a.newGame).toHaveBeenCalledWith(false);
  });

  it('commandes et crédits reviennent au titre', () => {
    const { m } = menus();
    m.title();
    click(root, '[data-act=controls]');
    expect(m.name).toBe('controls');
    expect(root.querySelectorAll('kbd').length).toBeGreaterThan(8);
    click(root, '[data-act=back]');
    expect(m.name).toBe('title');
    click(root, '[data-act=credits]');
    expect(m.name).toBe('credits');
    click(root, '[data-act=back]');
    expect(m.name).toBe('title');
  });

  it('options : volumes, qualité en boucle, tremblement, chaque changement est signalé', () => {
    const { m, a, s } = menus();
    m.options(() => m.title());
    const music = root.querySelector<HTMLInputElement>('input[data-k=music]')!;
    music.value = '0.3';
    music.dispatchEvent(new Event('input'));
    expect(s.music).toBe(0.3);
    const q = root.querySelector<HTMLButtonElement>('[data-k=quality]')!;
    q.click();
    expect(s.quality).toBe('high');
    q.click();
    q.click();
    expect(s.quality).toBe('auto');
    q.dispatchEvent(new CustomEvent('side', { detail: -1 }));
    expect(s.quality).toBe('low');
    expect(q.textContent).toBe(t('opt.quality.low'));
    click(root, '[data-k=shake]');
    expect(s.shake).toBe(false);
    expect(a.settingsChanged).toHaveBeenCalledTimes(6);
    click(root, '[data-act=back]');
    expect(m.name).toBe('title');
  });

  it('pause : reprendre, sauvegarder et quitter, sous-menus qui reviennent à la pause', () => {
    const { m, a } = menus();
    m.pause();
    click(root, '[data-act=controls]');
    click(root, '[data-act=back]');
    expect(m.name).toBe('pause');
    click(root, '[data-act=options]');
    click(root, '[data-act=back]');
    expect(m.name).toBe('pause');
    click(root, '[data-act=resume]');
    expect(a.resume).toHaveBeenCalled();
    click(root, '[data-act=quit]');
    expect(a.saveQuit).toHaveBeenCalled();
    expect(a.sound).toHaveBeenCalledWith('back');
  });

  it('carte : sans voile, pas de cap possible ; avec voile, on choisit une île découverte', () => {
    const { m, a } = menus();
    const s = createGame(1, false);
    m.map(s);
    expect(root.querySelector('[data-course]')).toBeNull();
    expect(root.textContent).toContain(t('map.noSail'));
    click(root, '[data-act=close]');
    expect(a.closeMap).toHaveBeenCalled();

    const later = runBot(1, { stopWhen: (g) => g.islands.filter((i) => i.discovered).length >= 2 && hasStation(g.raft.tiles, 'voile') }).state;
    m.map(later);
    const svg = root.querySelector('svg.chart')!;
    expect(svg.innerHTML).not.toMatch(/NaN|Infinity/);
    const btn = root.querySelector<HTMLElement>('[data-course]');
    expect(btn).not.toBeNull();
    btn!.click();
    expect(a.setCourse).toHaveBeenCalledWith(btn!.dataset.course);
  });

  it('fin de partie : statistiques, rejouer dans le même mode, retour au titre', () => {
    const { m, a } = menus();
    const s = createGame(2, true);
    s.mode = 'lost';
    s.loseReason = 'lose.both';
    s.time = 125;
    m.end(s);
    expect(root.textContent).toContain('2 min 05');
    expect(root.querySelector('.end-shade.lost')).not.toBeNull();
    click(root, '[data-act=retry]');
    expect(a.newGame).toHaveBeenCalledWith(true);
    click(root, '[data-act=title]');
    expect(a.toTitle).toHaveBeenCalled();
  });

  it('chargement, bannière d’arrivée et fermeture', () => {
    const { m } = menus();
    m.loading(0.5);
    expect(m.name).toBe('loading');
    m.loading(0.8);
    expect(root.querySelector<HTMLElement>('.load-bar i')!.style.transform).toBe('scaleX(0.8)');
    m.arrival('recifs');
    const banner = root.querySelector('.arrival')!;
    expect(banner.classList.contains('show')).toBe(true);
    expect(banner.textContent).toContain(t('island.recifs'));
    vi.advanceTimersByTime(4300);
    expect(banner.classList.contains('show')).toBe(false);
    expect(m.open).toBe(true);
    m.close();
    expect(m.open).toBe(false);
    vi.advanceTimersByTime(300);
    expect(root.querySelector('[data-screen]')).toBeNull();
  });

  it('Échap dans un sous-menu revient en arrière', () => {
    const { m } = menus();
    m.title();
    click(root, '[data-act=controls]');
    window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code: 'Escape' }));
    expect(m.name).toBe('title');
  });
});

describe('HUD', () => {
  it('se met à jour pendant une partie entière sans erreur et sans texte manquant', () => {
    const hud = new Hud(root);
    let n = 0;
    runBot(3, {
      stopWhen: (s) => {
        if (++n % 120 === 0) hud.update(s, false);
        return false;
      },
    });
    expect(root.innerHTML).not.toMatch(/NaN|undefined|hud\.|weather\./);
    expect(root.querySelector('.pc-badge')!.textContent).toBe('');
    expect(root.querySelectorAll('.pc-badge')[1]!.textContent).toBe(t('player.ai'));
  });

  it('n’écrit dans le DOM que ce qui change', () => {
    const hud = new Hud(root);
    const s = createGame(4, true);
    hud.update(s, true);
    const bar = root.querySelector<HTMLElement>('.bar-health i')!;
    const top = root.querySelector('.hud-top')!;
    const set = vi.fn();
    const style = bar.style;
    const topHtml = top.innerHTML;
    Object.defineProperty(bar, 'style', { get: () => new Proxy(style, { set: (o, k, v) => (set(k, v), Reflect.set(o, k, v)) }) });
    hud.update(s, true);
    expect(set).not.toHaveBeenCalled();
    expect(top.innerHTML).toBe(topHtml);
    s.players[0].health = 10;
    hud.update(s, true);
    expect(set).toHaveBeenCalledWith('transform', 'translateX(-90%)');
    expect(root.querySelector('.pcard.p0')!.classList.contains('low')).toBe(true);
  });

  it('inventaire : le chiffre change et la case vide est marquée', () => {
    const hud = new Hud(root);
    const s = createGame(4, true);
    for (const id of ITEM_IDS) s.inv[id] = 0;
    hud.update(s, true);
    const first = root.querySelector('.inv-cell')!;
    expect(first.classList.contains('zero')).toBe(true);
    s.inv[ITEM_IDS[0]] = 7;
    hud.update(s, true);
    expect(first.querySelector('b')!.textContent).toBe('7');
    expect(first.classList.contains('zero')).toBe(false);
    expect(first.classList.contains('pop')).toBe(true);
  });

  it('menu de construction : ouvert pour un humain, jamais pour l’IA en solo', () => {
    const hud = new Hud(root);
    const s = createGame(4, false);
    s.players[0].buildSel = 0;
    s.players[1].buildSel = 0;
    hud.update(s, false);
    const [p0, p1] = root.querySelectorAll('.build-panel');
    expect(p0!.classList.contains('open')).toBe(true);
    expect(p1!.classList.contains('open')).toBe(false);
    s.players[0].buildSel = null;
    hud.update(s, false);
    expect(p0!.classList.contains('open')).toBe(false);
  });

  it('menu de construction : les touches affichées suivent l’appareil utilisé', () => {
    const hud = new Hud(root);
    const s = createGame(4, true);
    s.players[0].buildSel = 0;
    s.players[1].buildSel = 0;
    const keys = (i: number) => root.querySelectorAll('.build-panel')[i]!.querySelector('.bp-keys')!.textContent!.replace(/\s+/g, ' ').trim();
    hud.update(s, true);
    expect(keys(0)).toBe(`R ${t('build.keys.next')} · Espace ${t('build.keys.place')} · ${keyLabel('KeyQ')} ${t('build.keys.close')}`);
    expect(keys(1)).toContain(t('build.keys.place'));
    hud.update(s, true, 'pad');
    expect(keys(0)).toBe(`B ${t('build.keys.next')} · A ${t('build.keys.place')} · Y ${t('build.keys.close')}`);
    hud.update(s, true, 'touch');
    expect(keys(0)).toBe(`${t('touch.build')} ${t('build.keys.next')} · ${t('touch.action')} ${t('build.keys.place')} · ${t('touch.eat')} ${t('build.keys.close')}`);
    // Le doigt ne pilote que Lio : le joueur 2 garde ses touches de clavier.
    expect(keys(1)).not.toContain(t('touch.build'));
    expect(buildKeyLabels(1, 'touch')).toEqual(buildKeyLabels(1, 'keyboard'));
  });

  it('les messages s’empilent à quatre au plus puis disparaissent', () => {
    const hud = new Hud(root);
    for (let i = 0; i < 6; i++) hud.toast(`<b>message ${i}</b>`, 'warn');
    const box = root.querySelector('.toasts')!;
    expect(box.children.length).toBe(4);
    expect(box.innerHTML).toContain('&lt;b&gt;');
    vi.advanceTimersByTime(4000);
    expect(box.children.length).toBe(0);
    hud.show(false);
    expect(hud.root.classList.contains('hidden')).toBe(true);
  });

  it('coût : les ingrédients manquants sont signalés', () => {
    const s = createGame(1, true);
    for (const id of ITEM_IDS) s.inv[id] = 0;
    s.inv[ITEM_IDS[0]] = 5;
    const html = costHtml({ [ITEM_IDS[0]]: 3, [ITEM_IDS[1]]: 2 }, s.inv);
    const div = document.createElement('div');
    div.innerHTML = html;
    const costs = div.querySelectorAll('.cost');
    expect(costs[0]!.classList.contains('miss')).toBe(false);
    expect(costs[1]!.classList.contains('miss')).toBe(true);
  });
});

describe('réglages et utilitaires DOM', () => {
  it('réglages : valeurs par défaut, bornage, JSON abîmé, stockage indisponible', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    saveSettings({ music: 0.2, sfx: 0.4, quality: 'low', shake: false });
    expect(loadSettings()).toEqual({ music: 0.2, sfx: 0.4, quality: 'low', shake: false });
    localStorage.setItem('kevmaree.settings', JSON.stringify({ music: 7, sfx: -2, quality: 'ultra' }));
    expect(loadSettings()).toEqual({ music: 1, sfx: 0, quality: 'auto', shake: true });
    localStorage.setItem('kevmaree.settings', '{pas du json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => saveSettings(DEFAULT_SETTINGS)).not.toThrow();
    spy.mockRestore();
  });

  it('esc neutralise le HTML', () => {
    expect(esc(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });

  it('icônes : WebP si chargé, sinon icône vectorielle de secours', () => {
    setAvailableIcons(['portrait_lio']);
    expect(iconUrl('portrait_lio')).toMatch(/portrait_lio\.webp$/);
    expect(iconUrl('ico_fragment')).not.toMatch(/\.webp$/);
    expect(hasArt('titre')).toBe(false);
    expect(artStyle('titre')).toBe('');
    setAvailableIcons(['titre']);
    expect(artStyle('titre')).toContain('titre.webp');
  });
});
