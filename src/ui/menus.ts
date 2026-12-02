import { fmtTime, nextGoal, performanceLine, winTitle, type WinRecord } from '../app/praise';
import { t } from '../i18n/fr';
import { keyLabel, P1_KEYS, P2_KEYS, PAUSE_KEYS } from '../input/bindings';
import { dockableIsland, ISLAND_ORDER, islandById } from '../sim/islands';
import { hasStation } from '../sim/raft';
import type { GameState, IslandKind } from '../sim/types';
import { artStyle, el, esc, hasArt, iconUrl } from './dom';
import { VERSION } from '../native/version';
import { MenuNav } from './nav';
import type { Settings } from './settings';

export interface MenuActions {
  continueGame(): void;
  newGame(coop: boolean): void;
  resume(): void;
  saveQuit(): void;
  setCourse(id: IslandKind | null): void;
  dockNearby(): void;
  closeMap(): void;
  settingsChanged(s: Settings): void;
  toTitle(): void;
  sound(kind: 'move' | 'ok' | 'back'): void;
}

const ILLUS: Record<IslandKind, string> = { palmes: 'ile_palmes', recifs: 'ile_recifs', braise: 'ile_volcan', phare: 'phare' };

/** Écrans plein cadre : titre, choix du mode, pause, options, commandes, carte, fin. */
export class Menus {
  readonly root = el('div', 'screens');
  readonly nav = new MenuNav();
  private current: HTMLElement | null = null;
  private banner = el('div', 'arrival');
  hasSave = false;

  constructor(
    parent: HTMLElement,
    private a: MenuActions,
    private settings: Settings,
  ) {
    parent.appendChild(this.root);
    parent.appendChild(this.banner);
    this.nav.onMove = () => a.sound('move');
  }

  get open(): boolean {
    return !!this.current;
  }

  get name(): string {
    return this.current?.dataset.screen ?? '';
  }

  close(): void {
    if (this.current) {
      const c = this.current;
      c.classList.add('leaving');
      setTimeout(() => c.remove(), 260);
    }
    this.current = null;
    this.nav.attach(null);
    this.root.classList.remove('dim', 'title-mode');
  }

  private show(name: string, html: string, opts: { back?: () => void; dim?: boolean; cls?: string } = {}): HTMLElement {
    if (this.current) this.current.remove();
    const panel = el('div', `screen screen-${name} ${opts.cls ?? ''}`, html);
    panel.dataset.screen = name;
    this.root.appendChild(panel);
    this.root.classList.toggle('dim', !!opts.dim);
    this.current = panel;
    this.nav.attach(panel, opts.back ?? null);
    panel.querySelectorAll<HTMLElement>('button').forEach((b) => {
      b.addEventListener('click', () => this.a.sound(b.classList.contains('ghost') ? 'back' : 'ok'));
    });
    return panel;
  }

  private bind(panel: HTMLElement, sel: string, fn: () => void): void {
    panel.querySelector<HTMLElement>(sel)?.addEventListener('click', fn);
  }

  loading(k: number): void {
    if (this.name !== 'loading') {
      this.show('loading', `<div class="loader"><div class="logo small">${t('game.title')}</div><div class="load-bar"><i></i></div><p>${t('loading')}</p></div>`);
    }
    const bar = this.current?.querySelector<HTMLElement>('.load-bar i');
    if (bar) bar.style.transform = `scaleX(${k})`;
  }

  title(): void {
    const p = this.show(
      'title',
      `<div class="title-art ${hasArt('titre') ? '' : 'live'}"${artStyle('titre')}></div>
       <div class="title-shade"></div>
       <div class="title-box">
         <h1 class="logo"><span class="logo-k">Kev</span><span class="logo-m">marée</span></h1>
         <p class="tagline">${t('game.tagline')}</p>
         <div class="menu-col">
           ${
             this.hasSave
               ? `<button class="btn primary big" data-nav data-act="continue">${t('menu.continue')}</button>`
               : `<button class="btn primary big" data-nav data-act="play">${t('menu.play')}</button>`
           }
           <div class="menu-sub">
             <button class="btn ghost" data-nav data-act="new">${t(this.hasSave ? 'menu.new' : 'menu.modes')}</button>
             <button class="btn ghost" data-nav data-act="controls">${t('menu.controls')}</button>
             <button class="btn ghost" data-nav data-act="options">${t('menu.options')}</button>
             <button class="btn ghost" data-nav data-act="credits">${t('menu.credits')}</button>
           </div>
         </div>
       </div>
       <div class="version">${t('game.version', { v: VERSION })}</div>`,
      { cls: 'title' },
    );
    this.root.classList.add('title-mode');
    this.bind(p, '[data-act=continue]', () => this.a.continueGame());
    // Première partie en un toucher : seul ; le jeu à deux reste à un bouton dans le menu.
    this.bind(p, '[data-act=play]', () => this.a.newGame(false));
    this.bind(p, '[data-act=new]', () => (this.hasSave ? this.confirmNew() : this.modes()));
    this.bind(p, '[data-act=controls]', () => this.controls(() => this.title()));
    this.bind(p, '[data-act=options]', () => this.options(() => this.title()));
    this.bind(p, '[data-act=credits]', () => this.credits());
  }

  private confirmNew(): void {
    const p = this.show(
      'confirm',
      `<div class="card narrow"><h2>${t('menu.new')}</h2><p>${t('menu.overwrite')}</p>
        <div class="menu-col"><button class="btn primary" data-nav data-act="yes">${t('menu.confirm')}</button>
        <button class="btn ghost" data-nav data-act="no">${t('menu.back')}</button></div></div>`,
      { back: () => this.title(), dim: true },
    );
    this.bind(p, '[data-act=yes]', () => this.modes());
    this.bind(p, '[data-act=no]', () => this.title());
  }

  modes(): void {
    const p = this.show(
      'modes',
      `<div class="card wide"><h2>${t('menu.new')}</h2>
        <div class="mode-row">
          <button class="mode" data-nav data-act="solo">
            <div class="mode-art"><img src="${iconUrl('portrait_lio')}" alt=""><img class="small" src="${iconUrl('portrait_maelle')}" alt=""></div>
            <h3>${t('menu.solo')}</h3><p>${t('menu.solo.desc')}</p></button>
          <button class="mode" data-nav data-act="coop">
            <div class="mode-art"><img src="${iconUrl('portrait_lio')}" alt=""><img src="${iconUrl('portrait_maelle')}" alt=""></div>
            <h3>${t('menu.coop')}</h3><p>${t('menu.coop.desc')}</p></button>
        </div>
        <button class="btn ghost" data-nav data-act="back">${t('menu.back')}</button></div>`,
      { back: () => this.title(), dim: true },
    );
    this.bind(p, '[data-act=solo]', () => this.a.newGame(false));
    this.bind(p, '[data-act=coop]', () => this.a.newGame(true));
    this.bind(p, '[data-act=back]', () => this.title());
  }

  controls(back: () => void): void {
    const row = (label: string, k1: string, k2: string) => `<tr><td>${label}</td><td>${k1}</td><td>${k2}</td></tr>`;
    const kb = (codes: string[]) => codes.slice(0, 1).map((c) => `<kbd>${esc(keyLabel(c))}</kbd>`).join(' ');
    const move = (k: typeof P1_KEYS) => [k.up, k.left, k.down, k.right].map((c) => `<kbd>${esc(keyLabel(c[0]!))}</kbd>`).join('');
    const p = this.show(
      'controls',
      `<div class="card wide"><h2>${t('controls.title')}</h2>
        <table class="ctl"><thead><tr><th></th><th>${t('controls.p1')}</th><th>${t('controls.p2')}</th></tr></thead><tbody>
        ${row(t('controls.move'), move(P1_KEYS), move(P2_KEYS))}
        ${row(t('controls.action'), kb(P1_KEYS.action), kb(P2_KEYS.action))}
        ${row(t('controls.hook'), kb(P1_KEYS.hook), kb(P2_KEYS.hook))}
        ${row(t('controls.consume'), kb(P1_KEYS.consume), kb(P2_KEYS.consume))}
        ${row(t('controls.build'), kb(P1_KEYS.build), kb(P2_KEYS.build))}
        ${row(t('controls.pause'), kb(PAUSE_KEYS), '')}
        </tbody></table>
        <div class="ctl-extra">
          <p><b>${t('controls.pad')}</b> : stick gauche se déplacer · A action · X grappin (stick droit pour viser) · Y manger · B construire · Start pause</p>
          <p><b>${t('controls.touch')}</b> : joystick à gauche, boutons à droite</p>
          <p>${t('controls.mouse')}</p>
          <p class="tip">${t('controls.tip')}</p>
        </div>
        <button class="btn ghost" data-nav data-act="back">${t('menu.back')}</button></div>`,
      { back, dim: true },
    );
    this.bind(p, '[data-act=back]', back);
  }

  options(back: () => void): void {
    const s = this.settings;
    const q = (v: Settings['quality']) => t(v === 'auto' ? 'opt.quality.auto' : v === 'high' ? 'opt.quality.high' : 'opt.quality.low');
    const p = this.show(
      'options',
      `<div class="card narrow"><h2>${t('menu.options')}</h2>
        <label class="opt">${t('opt.music')}<input data-nav type="range" min="0" max="1" step="0.1" value="${s.music}" data-k="music"></label>
        <label class="opt">${t('opt.sfx')}<input data-nav type="range" min="0" max="1" step="0.1" value="${s.sfx}" data-k="sfx"></label>
        <div class="opt">${t('opt.quality')}<button class="pill" data-nav data-side="1" data-k="quality">${q(s.quality)}</button></div>
        <div class="opt">${t('opt.shake')}<button class="pill" data-nav data-side="1" data-k="shake">${t(s.shake ? 'opt.on' : 'opt.off')}</button></div>
        <div class="opt">${t('opt.fullscreen')}<button class="pill" data-nav data-k="fs">⛶</button></div>
        <button class="btn ghost" data-nav data-act="back">${t('menu.back')}</button></div>`,
      { back, dim: true },
    );
    p.querySelectorAll<HTMLInputElement>('input[type=range]').forEach((r) =>
      r.addEventListener('input', () => {
        (s as unknown as Record<string, number>)[r.dataset.k!] = Number(r.value);
        this.a.settingsChanged(s);
      }),
    );
    const qBtn = p.querySelector<HTMLButtonElement>('[data-k=quality]')!;
    const cycleQ = (d = 1) => {
      const order: Settings['quality'][] = ['auto', 'high', 'low'];
      s.quality = order[(order.indexOf(s.quality) + d + 3) % 3]!;
      qBtn.textContent = q(s.quality);
      this.a.settingsChanged(s);
    };
    qBtn.addEventListener('click', () => cycleQ());
    qBtn.addEventListener('side', (e) => cycleQ((e as CustomEvent<number>).detail));
    const shBtn = p.querySelector<HTMLButtonElement>('[data-k=shake]')!;
    const toggle = () => {
      s.shake = !s.shake;
      shBtn.textContent = t(s.shake ? 'opt.on' : 'opt.off');
      this.a.settingsChanged(s);
    };
    shBtn.addEventListener('click', toggle);
    shBtn.addEventListener('side', toggle);
    this.bind(p, '[data-k=fs]', () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen?.().catch(() => undefined);
    });
    this.bind(p, '[data-act=back]', back);
  }

  private credits(): void {
    const p = this.show('credits', `<div class="card narrow"><h2>${t('menu.credits')}</h2><p>${t('credits.text')}</p><button class="btn ghost" data-nav data-act="back">${t('menu.back')}</button></div>`, {
      back: () => this.title(),
      dim: true,
    });
    this.bind(p, '[data-act=back]', () => this.title());
  }

  pause(): void {
    const p = this.show(
      'pause',
      `<div class="card narrow"><h2>${t('menu.paused')}</h2><div class="menu-col">
        <button class="btn primary" data-nav data-act="resume">${t('menu.resume')}</button>
        <button class="btn" data-nav data-act="controls">${t('menu.controls')}</button>
        <button class="btn" data-nav data-act="options">${t('menu.options')}</button>
        <button class="btn ghost" data-nav data-act="quit">${t('menu.saveQuit')}</button></div></div>`,
      { back: () => this.a.resume(), dim: true },
    );
    this.bind(p, '[data-act=resume]', () => this.a.resume());
    this.bind(p, '[data-act=controls]', () => this.controls(() => this.pause()));
    this.bind(p, '[data-act=options]', () => this.options(() => this.pause()));
    this.bind(p, '[data-act=quit]', () => this.a.saveQuit());
  }

  map(s: GameState): void {
    const sail = hasStation(s.raft.tiles, 'voile');
    const near = dockableIsland(s);
    const pts = s.islands.filter((i) => i.discovered);
    const all = [s.raft.world, ...pts.map((i) => i.pos)];
    const minX = Math.min(...all.map((p) => p.x)) - 900;
    const maxX = Math.max(...all.map((p) => p.x)) + 900;
    const minY = Math.min(...all.map((p) => p.y)) - 900;
    const maxY = Math.max(...all.map((p) => p.y)) + 900;
    const W = 600;
    const H = 380;
    const k = Math.min(W / (maxX - minX), H / (maxY - minY));
    const px = (x: number) => (x - minX) * k + (W - (maxX - minX) * k) / 2;
    const py = (y: number) => (y - minY) * k + (H - (maxY - minY) * k) / 2;
    const marks = pts
      .map(
        (i) => `<g class="m-isl ${i.done ? 'done' : ''} ${s.raft.target === i.id ? 'target' : ''}">
          <circle cx="${px(i.pos.x)}" cy="${py(i.pos.y)}" r="${Math.max(10, i.radius * k)}"></circle>
          <text x="${px(i.pos.x)}" y="${py(i.pos.y) - Math.max(14, i.radius * k + 6)}">${esc(t(`island.${i.id}`))}</text></g>`,
      )
      .join('');
    const target = s.raft.target ? islandById(s, s.raft.target) : null;
    const line = target ? `<line class="m-course" x1="${px(s.raft.world.x)}" y1="${py(s.raft.world.y)}" x2="${px(target.pos.x)}" y2="${py(target.pos.y)}"></line>` : '';
    const wind = `<g class="m-wind" transform="translate(${W - 46},46) rotate(${(s.weather.windDir * 180) / Math.PI})"><circle r="26"></circle><path d="M-14,0 L14,0 M6,-7 L14,0 L6,7"></path></g>`;
    const cards = ISLAND_ORDER.map((id) => {
      const isl = islandById(s, id);
      if (!isl.discovered) return `<div class="isl-card unknown"><div class="isl-art"></div><h4>${t('island.unknown')}</h4></div>`;
      const d = Math.round(Math.hypot(isl.pos.x - s.raft.world.x, isl.pos.y - s.raft.world.y) / 40);
      const isTarget = s.raft.target === id;
      return `<div class="isl-card ${isl.done ? 'done' : ''} ${isTarget ? 'target' : ''}">
        <div class="isl-art" style="background-image:url('${iconUrl(ILLUS[id])}')"></div>
        <h4>${t(`island.${id}`)}</h4>
        <p>${isl.done ? t('map.done') : t(`island.${id}.desc`)}</p>
        <small>${t('map.distance', { d })}</small>
        ${sail && !isTarget ? `<button class="btn small" data-nav data-course="${id}">${t('map.setCourse')}</button>` : isTarget ? `<span class="tag">${t('map.course')}</span>` : ''}
      </div>`;
    }).join('');
    const p = this.show(
      'map',
      `<div class="card map-card"><h2>${t('map.title')}</h2><p class="sub">${sail ? t('map.subtitle') : t('map.noSail')}</p>
        <svg class="chart" viewBox="0 0 ${W} ${H}"><defs><pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0 L0 0 0 40" fill="none" stroke="rgba(11,57,84,0.12)"/></pattern></defs>
          <rect width="${W}" height="${H}" fill="url(#grid)"/>${line}${marks}
          <g class="m-raft" transform="translate(${px(s.raft.world.x)},${py(s.raft.world.y)})"><rect x="-7" y="-7" width="14" height="14" rx="2"/></g>${wind}</svg>
        <div class="isl-row">${cards}</div>
        <div class="menu-row">
          ${near && near.done ? `<button class="btn" data-nav data-act="dock">${t('map.dockHere')}</button>` : ''}
          ${s.raft.target ? `<button class="btn ghost" data-nav data-act="stop">${t('map.stop')}</button>` : ''}
          <button class="btn ghost" data-nav data-act="close">${t('map.close')}</button></div></div>`,
      { back: () => this.a.closeMap(), dim: true },
    );
    p.querySelectorAll<HTMLElement>('[data-course]').forEach((b) => b.addEventListener('click', () => this.a.setCourse(b.dataset.course as IslandKind)));
    this.bind(p, '[data-act=dock]', () => this.a.dockNearby());
    this.bind(p, '[data-act=stop]', () => this.a.setCourse(null));
    this.bind(p, '[data-act=close]', () => this.a.closeMap());
  }

  /**
   * Fin de traversée. Victoire : titre qui varie, phrase qui nomme la performance, bilan, puis la
   * prochaine récompense en dernier. Échec : court, dit pourquoi, se relance en un toucher.
   * Les éléments arrivent en file toutes les 300 ms (`--i`).
   */
  end(s: GameState, win: WinRecord | null = null): void {
    const won = s.mode === 'won';
    const all: [string, string | number][] = [
      ['end.stats.days', s.day],
      ['end.stats.time', fmtTime(s.time)],
      ['end.stats.hooked', s.stats.hooked],
      ['end.stats.fish', s.stats.fish],
      ['end.stats.repelled', s.stats.repelled],
      ['end.stats.built', s.stats.built],
      ['end.stats.revives', s.stats.revives],
    ];
    const shown: [string, string | number][] = won ? all : [all[0]!, all[1]!, ['end.stats.fragments', `${s.fragments.length}/3`]];
    const stats = shown.map(([k, v]) => `<div class="stat"><b>${v}</b><span>${t(k)}</span></div>`).join('');
    const p = this.show(
      'end',
      `<div class="end-art ${hasArt(won ? 'fin' : 'naufrage') ? '' : 'live'}"${artStyle(won ? 'fin' : 'naufrage')}></div><div class="end-shade ${won ? 'won' : 'lost'}"></div>
       <div class="end-box ${won ? 'won' : 'lost'}"><h1 style="--i:0">${esc(won ? winTitle(s, win?.wins) : t('end.lose.title'))}</h1>
         <p class="end-line" style="--i:1">${esc(performanceLine(s))}</p>
         <div class="stats" style="--i:2">${stats}</div>
         <p class="end-next" style="--i:4">${esc(nextGoal(s, win))}</p>
         <div class="menu-row" style="--i:3"><button class="btn primary" data-nav data-act="retry">${t(won ? 'menu.again' : 'menu.retry')}</button>
         <button class="btn ghost" data-nav data-act="title">${t('menu.title')}</button></div></div>`,
      { cls: 'title' },
    );
    this.bind(p, '[data-act=retry]', () => this.a.newGame(s.coop));
    this.bind(p, '[data-act=title]', () => this.a.toTitle());
  }

  hideArrival(): void {
    this.banner.classList.remove('show');
  }

  arrival(id: IslandKind): void {
    this.banner.innerHTML = `<div class="arr-art" style="background-image:url('${iconUrl(ILLUS[id])}')"></div><div class="arr-text"><small>${t('arrival.title')}</small><h2>${t(`island.${id}`)}</h2><p>${t(`island.${id}.desc`)}</p></div>`;
    this.banner.classList.remove('show');
    void this.banner.offsetWidth;
    this.banner.classList.add('show');
    setTimeout(() => this.banner.classList.remove('show'), 4200);
  }
}
