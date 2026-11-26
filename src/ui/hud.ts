import { t } from '../i18n/fr';
import { keyLabel, P1_KEYS, P2_KEYS } from '../input/bindings';
import { islandById, ISLAND_ORDER } from '../sim/islands';
import { canAfford, OFFERINGS, RECIPES } from '../sim/items';
import { hasStation } from '../sim/raft';
import { ITEM_IDS, type GameState, type ItemId } from '../sim/types';
import { darkness } from '../render/atmosphere';
import { el, esc, iconUrl } from './dom';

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

  toast(text: string, kind: 'info' | 'good' | 'warn' = 'info'): void {
    const n = el('div', `toast ${kind}`, esc(text));
    this.toasts.appendChild(n);
    while (this.toasts.children.length > 4) this.toasts.firstChild?.remove();
    setTimeout(() => n.classList.add('out'), 3200);
    setTimeout(() => n.remove(), 3800);
  }

  update(s: GameState, coop: boolean): void {
    s.players.forEach((p, i) => {
      const c = this.cards[i]!;
      c.bars.health.style.transform = `scaleX(${Math.max(0, p.health) / 100})`;
      c.bars.hunger.style.transform = `scaleX(${p.hunger / 100})`;
      c.bars.thirst.style.transform = `scaleX(${p.thirst / 100})`;
      c.root.classList.toggle('down', p.state === 'down');
      c.root.classList.toggle('low', p.hunger < 25 || p.thirst < 25 || p.health < 30);
      c.badge.textContent = !coop && i === 1 ? t('player.ai') : '';
    });
    for (const id of ITEM_IDS) {
      const c = this.invCells.get(id)!;
      const n = s.inv[id];
      const b = c.querySelector('b')!;
      if (b.textContent !== String(n)) {
        b.textContent = String(n);
        c.classList.remove('pop');
        void c.offsetWidth;
        c.classList.add('pop');
      }
      c.classList.toggle('zero', n === 0);
    }
    this.updateTop(s);
    this.updateObjective(s);
    s.players.forEach((_p, i) => this.updateBuild(s, i, coop));
  }

  private updateTop(s: GameState): void {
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
    const key = `${Math.round(s.dayTime * 120)}|${s.day}|${s.weather.kind}|${Math.round(s.weather.windDir * 20)}|${s.fragments.length}`;
    if (key !== this.lastTop) {
      this.top.innerHTML = html;
      this.lastTop = key;
    }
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
      this.objective.style.visibility = text ? '' : 'hidden';
      this.objective.classList.remove('flash');
      void this.objective.offsetWidth;
      this.objective.classList.add('flash');
    }
  }

  private updateBuild(s: GameState, i: number, coop: boolean): void {
    const p = s.players[i]!;
    const panel = this.buildPanels[i]!;
    if (p.buildSel === null || (p.ai && !coop)) {
      if (this.lastBuild[i] !== '') {
        panel.classList.remove('open');
        this.lastBuild[i] = '';
      }
      return;
    }
    const keys = i === 0 ? P1_KEYS : P2_KEYS;
    const key = `${p.buildSel}|${ITEM_IDS.map((k) => s.inv[k]).join(',')}`;
    if (key === this.lastBuild[i]) return;
    this.lastBuild[i] = key;
    const r = RECIPES[p.buildSel]!;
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
      <div class="bp-keys"><kbd>${keyLabel(keys.build[0]!)}</kbd> suivant · <kbd>${keyLabel(keys.action[0]!)}</kbd> poser · <kbd>${keyLabel(keys.consume[0]!)}</kbd> fermer</div>`;
    panel.classList.add('open');

  }
}
