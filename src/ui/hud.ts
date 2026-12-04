import { t } from '../i18n/fr';
import { keyLabel, P1_KEYS, P2_KEYS } from '../input/bindings';
import { islandById, ISLAND_ORDER } from '../sim/islands';
import { canAfford, OFFERINGS, RECIPES } from '../sim/items';
import { hasStation } from '../sim/raft';
import { ITEM_IDS, type GameState, type ItemId } from '../sim/types';
import { darkness } from '../render/atmosphere';
import { el, esc, iconUrl } from './dom';
import { cordeTransform, type Amarrage } from './habillage/pieces';

/** Appareil utilisé en dernier : les touches affichées s'y adaptent. */
export type Device = 'keyboard' | 'pad' | 'touch';

/** Libellés « suivant / poser / fermer » du menu de construction selon l'appareil. */
export function buildKeyLabels(player: number, device: Device): [string, string, string] {
  if (device === 'touch' && player === 0) return [t('touch.build'), t('touch.action'), t('touch.eat')];
  if (device === 'pad') return ['B', 'A', 'Y'];
  const k = player === 0 ? P1_KEYS : P2_KEYS;
  return [keyLabel(k.build[0]!), keyLabel(k.action[0]!), keyLabel(k.consume[0]!)];
}

const ICON: Record<ItemId, string> = {
  bois: 'ico_bois',
  fibre: 'ico_fibre',
  ferraille: 'ico_ferraille',
  coco: 'ico_coco',
  poisson: 'ico_poisson',
  poisson_grille: 'ico_poisson_grille',
  eau: 'ico_eau',
  pierre: 'ico_pierre',
  baie: 'ico_baie',
};

const WEATHER_ICON: Record<string, string> = {
  calme: '☀',
  brise: '🌬',
  pluie: '🌧',
  orage: '⛈',
  brume: '🌫',
};

export function itemIcon(id: ItemId): string {
  return `<img class="ico" data-icon="${ICON[id]}" src="${iconUrl(ICON[id])}" alt="">`;
}

export function costHtml(cost: Partial<Record<ItemId, number>>, inv: Record<ItemId, number>): string {
  return (Object.keys(cost) as ItemId[])
    .map((k) => `<span class="cost ${inv[k] >= (cost[k] ?? 0) ? '' : 'miss'}">${itemIcon(k)}<b>${cost[k]}</b></span>`)
    .join('');
}

/** Les cordes de Lio sont nouées à gauche, celles de Maëlle à droite. */
const AMARRAGE: readonly Amarrage[] = ['gauche', 'droite'];

/** Écrit la longueur d'une jauge (une corde) seulement si elle a bougé d'au moins 0,5 %. */
function setBar(bar: HTMLElement, cache: Int16Array, i: number, value: number, amarrage: Amarrage): void {
  const q = Math.round(value * 2);
  if (cache[i] === q) return;
  cache[i] = q;
  bar.style.transform = cordeTransform(q, amarrage);
}

interface Card {
  root: HTMLElement;
  bars: Record<'health' | 'hunger' | 'thirst', HTMLElement>;
  badge: HTMLElement;
}

/** Interface en jeu (DOM) : cartes des naufragés, météo, objectif, inventaire, menu de construction. */
export class Hud {
  readonly root = el('div', 'hud');
  private cards: Card[] = [];
  private inv = el('div', 'hud-inv');
  private invCells = new Map<ItemId, HTMLElement>();
  private top = el('div', 'hud-top');
  private objective = el('div', 'hud-objective');
  private buildPanels = [el('div', 'build-panel p0'), el('div', 'build-panel p1')];
  private toasts = el('div', 'toasts');
  private lastBuild = ['', ''];
  private lastTop = '';
  private lastObj = '';
  /** L'objectif a changé de texte (donc peut-être de hauteur) depuis le dernier `takeLayoutChange`. */
  private layoutChanged = false;
  /** Dernières valeurs écrites dans le DOM : on n'écrit que ce qui change (pas de style recalculé à chaque image). */
  private barCache = [new Int16Array(3).fill(-1), new Int16Array(3).fill(-1)];
  private cardKey = ['', ''];
  private invNums = new Map<ItemId, HTMLElement>();
  private invLast = new Map<ItemId, number>();

  constructor(parent: HTMLElement) {
    parent.appendChild(this.root);
    for (const id of [0, 1] as const) {
      const root = el('div', `pcard p${id}`);
      root.innerHTML = `
        <div class="pc-portrait"><img data-icon="${id === 0 ? 'portrait_lio' : 'portrait_maelle'}" src="${iconUrl(id === 0 ? 'portrait_lio' : 'portrait_maelle')}" alt=""></div>
        <div class="pc-body">
          <div class="pc-name">${t(`player.${id}`)} <span class="pc-badge"></span></div>
          ${(['health', 'hunger', 'thirst'] as const)
            .map((k) => `<div class="bar bar-${k}" title="${t(`stat.${k}`)}"><i></i><span>${t(`stat.${k}`)}</span></div>`)
            .join('')}
        </div>`;
      this.root.appendChild(root);
      this.cards.push({
        root,
        bars: {
          health: root.querySelector('.bar-health i')!,
          hunger: root.querySelector('.bar-hunger i')!,
          thirst: root.querySelector('.bar-thirst i')!,
        },
        badge: root.querySelector('.pc-badge')!,
      });
    }
    this.root.appendChild(this.top);
    this.root.appendChild(this.objective);
    for (const id of ITEM_IDS) {
      const c = el('div', 'inv-cell', `${itemIcon(id)}<b>0</b>`);
      c.title = t(`item.${id}`);
      this.invCells.set(id, c);
      this.inv.appendChild(c);
    }
    this.root.appendChild(this.inv);
    for (const b of this.buildPanels) this.root.appendChild(b);
    parent.appendChild(this.toasts);
  }

  /** Recalcule les sources d'icônes une fois les images chargées (WebP ou secours vectoriel). */
  refreshIcons(): void {
    this.root.querySelectorAll<HTMLImageElement>('img[data-icon]').forEach((img) => {
      img.src = iconUrl(img.dataset.icon!);
    });
  }

  show(v: boolean): void {
    this.root.classList.toggle('hidden', !v);
  }

  /** Vrai une fois après chaque changement de texte de l'objectif (la bande libre a pu bouger). */
  takeLayoutChange(): boolean {
    const c = this.layoutChanged;
    this.layoutChanged = false;
    return c;
  }

  /** Bande libre entre le haut du HUD (jour, météo, objectif) et l'inventaire, en px CSS (lit la mise en page). */
  playBand(): { top: number; bottom: number } {
    const top = Math.max(this.top.getBoundingClientRect().bottom, this.objective.getBoundingClientRect().bottom);
    return { top, bottom: this.inv.getBoundingClientRect().top };
  }

  toast(text: string, kind: 'info' | 'good' | 'warn' = 'info'): void {
    const n = el('div', `toast ${kind}`, esc(text));
    this.toasts.appendChild(n);
    while (this.toasts.children.length > 4) this.toasts.firstChild?.remove();
    setTimeout(() => n.classList.add('out'), 3200);
    setTimeout(() => n.remove(), 3800);
  }

  update(s: GameState, coop: boolean, device: Device = 'keyboard'): void {
    for (let i = 0; i < 2; i++) {
      const p = s.players[i]!;
      const c = this.cards[i]!;
      const cache = this.barCache[i]!;
      const side = AMARRAGE[i]!;
      setBar(c.bars.health, cache, 0, Math.max(0, p.health), side);
      setBar(c.bars.hunger, cache, 1, p.hunger, side);
      setBar(c.bars.thirst, cache, 2, p.thirst, side);
      const down = p.state === 'down';
      const low = p.hunger < 25 || p.thirst < 25 || p.health < 30;
      const badge = !coop && i === 1 ? t('player.ai') : '';
      const key = `${down}|${low}|${badge}`;
      if (key !== this.cardKey[i]) {
        this.cardKey[i] = key;
        c.root.classList.toggle('down', down);
        c.root.classList.toggle('low', low);
        c.badge.textContent = badge;
      }
    }
    for (const id of ITEM_IDS) {
      const n = s.inv[id];
      const prev = this.invLast.get(id);
      if (prev === n) continue;
      const c = this.invCells.get(id)!;
      let b = this.invNums.get(id);
      if (!b) {
        b = c.querySelector('b')!;
        this.invNums.set(id, b);
      }
      b.textContent = String(n);
      if (prev !== undefined) {
        c.classList.remove('pop');
        void c.offsetWidth;
        c.classList.add('pop');
      }
      c.classList.toggle('zero', n === 0);
      this.invLast.set(id, n);
    }
    this.updateTop(s);
    this.updateObjective(s);
    for (let i = 0; i < 2; i++) this.updateBuild(s, i, coop, device);
  }

  private updateTop(s: GameState): void {
    const key = `${Math.round(s.dayTime * 120)}|${s.day}|${s.weather.kind}|${Math.round(s.weather.windDir * 20)}|${s.fragments.length}`;
    if (key === this.lastTop) return;
    const night = darkness(s.dayTime) > 0.5;
    const frag = ISLAND_ORDER.slice(0, 3)
      .map((id) => `<span class="frag ${s.fragments.includes(id) ? 'on' : ''}"><img src="${iconUrl('ico_fragment')}" alt=""></span>`)
      .join('');
    const sunAngle = s.dayTime * 360 - 90;
    const html = `
      <div class="clock" title="${night ? t('hud.night') : ''}">
        <div class="dial" style="--a:${sunAngle}deg"><i class="${night ? 'moon' : 'sun'}"></i></div>
        <div class="day">${t('hud.day', { n: s.day })}</div>
      </div>
      <div class="weather">
        <span class="w-ico">${WEATHER_ICON[s.weather.kind]}</span>
        <span class="w-label">${t(`weather.${s.weather.kind}`)}</span>
        <span class="wind" style="--w:${s.weather.windDir}rad;--s:${0.5 + s.weather.wind * 0.6}">➤</span>
      </div>
      <div class="frags">${frag}</div>`;
    this.top.innerHTML = html;
    this.lastTop = key;
  }

  private updateObjective(s: GameState): void {
    let text = '';
    let extra = '';
    const next = ISLAND_ORDER.map((id) => islandById(s, id)).find((i) => !i.done);
    if (s.mode === 'island' && s.scene) {
      const sc = s.scene;
      if (sc.solved) text = t('hud.objective.leave');
      else if (!sc.offered) {
        text = sc.islandId === 'phare' ? t('hud.objective.phare') : t('hud.objective.island');
        extra = `<div class="offer">${costHtml(OFFERINGS[sc.islandId], s.inv)}</div>`;
      } else text = t('hud.objective.plates');
    } else if (!hasStation(s.raft.tiles, 'voile')) text = t('hud.objective.start');
    else if (next) text = next.id === 'phare' ? t('hud.objective.phare') : t('hud.objective.sail', { island: t(`island.${next.id}`) });
    const key = text + extra;
    if (key !== this.lastObj) {
      this.objective.innerHTML = `<span class="obj-dot"></span><span>${esc(text)}</span>${extra}`;
      this.lastObj = key;
      this.layoutChanged = true;
      this.objective.style.visibility = text ? '' : 'hidden';
      this.objective.classList.remove('flash');
      void this.objective.offsetWidth;
      this.objective.classList.add('flash');
    }
  }

  private updateBuild(s: GameState, i: number, coop: boolean, device: Device): void {
    const p = s.players[i]!;
    const panel = this.buildPanels[i]!;
    if (p.buildSel === null || (p.ai && !coop)) {
      if (this.lastBuild[i] !== '') {
        panel.classList.remove('open');
        this.lastBuild[i] = '';
      }
      return;
    }
    const key = `${p.buildSel}|${device}|${ITEM_IDS.map((k) => s.inv[k]).join(',')}`;
    if (key === this.lastBuild[i]) return;
    this.lastBuild[i] = key;
    const r = RECIPES[p.buildSel]!;
    const [next, place, close] = buildKeyLabels(i, device);
    const cards = RECIPES.map(
      (rr, idx) => `<div class="bp-card ${idx === p.buildSel ? 'sel' : ''} ${canAfford(s.inv, rr.cost) ? '' : 'poor'}">
        <img src="${iconUrl(rr.id === 'plancher' ? 'ico_bois' : `st_${rr.id}`)}" alt="">
      </div>`,
    ).join('');
    panel.innerHTML = `
      <div class="bp-title">${t(`recipe.${r.id}`)}</div>
      <div class="bp-desc">${t(`recipe.${r.id}.desc`)}</div>
      <div class="bp-cost">${costHtml(r.cost, s.inv)}</div>
      <div class="bp-row">${cards}</div>
      <div class="bp-keys"><kbd>${esc(next)}</kbd> ${t('build.keys.next')} · <kbd>${esc(place)}</kbd> ${t('build.keys.place')} · <kbd>${esc(close)}</kbd> ${t('build.keys.close')}</div>`;
    panel.classList.add('open');

  }
}
