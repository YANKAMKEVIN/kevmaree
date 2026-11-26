import { createMemory, think, type AiMemory } from './ai/brain';
import { Audio } from './audio/audio';
import { CFG } from './config';
import { t } from './i18n/fr';
import { detectLayout, keyLabel, P1_KEYS, P2_KEYS, soloKeys } from './input/bindings';
import { InputManager } from './input/manager';
import { TouchControls } from './input/touch';
import { Assets } from './render/assets';
import { Renderer, type HintProvider } from './render/renderer';
import { defaultStore, SaveManager } from './save/save';
import { contextAction } from './sim/actions';
import type { Intent } from './sim/intent';
import { dockableIsland, setTarget } from './sim/islands';
import { dockAt } from './sim/scenes';
import { step } from './sim/step';
import type { GameEvent, GameState, IslandKind, ItemId, Player } from './sim/types';
import { createGame } from './sim/world';
import { Hud } from './ui/hud';
import { setAvailableIcons } from './ui/dom';
import { Menus } from './ui/menus';
import { loadSettings, saveSettings, type Settings } from './ui/settings';

type Phase = 'loading' | 'menu' | 'playing' | 'paused' | 'map' | 'ended';

const AUTOSAVE_EVERY = 30;
const DEMO_SEED = 9001;

/** Chef d'orchestre : boucle à pas fixe, scènes, interface, son, sauvegarde. */
export class Game {
  readonly assets = new Assets();
  readonly renderer: Renderer;
  readonly input = new InputManager();
  readonly audio = new Audio();
  readonly saves = new SaveManager(defaultStore());
  readonly hud: Hud;
  readonly menus: Menus;
  settings: Settings = loadSettings();
  state: GameState | null = null;
  phase: Phase = 'loading';
  private demo: GameState | null = null;
  private demoAi: AiMemory[] = [];
  private demoAcc = 0;
  private demoRuns = 0;
  speed = 1;
  botMode = false;
  private ai: [AiMemory, AiMemory] = [createMemory('lead'), createMemory('help')];
  private acc = 0;
  private last = 0;
  private saveT = 0;
  private fpsT = 0;
  private fpsFrames = 0;
  private slowSeconds = 0;
  private mapFor = 0;
  private wasNight = false;

  constructor(readonly root: HTMLElement) {
    const canvas = root.querySelector<HTMLCanvasElement>('canvas.game')!;
    this.renderer = new Renderer(canvas, this.assets);
    this.hud = new Hud(root);
    this.hud.show(false);
    this.menus = new Menus(
      root,
      {
        continueGame: () => this.continueGame(),
        newGame: (coop) => this.newGame(coop),
        resume: () => this.resume(),
        saveQuit: () => this.saveQuit(),
        setCourse: (id) => this.setCourse(id),
        dockNearby: () => this.dockNearby(),
        closeMap: () => this.resume(),
        settingsChanged: (s) => this.applySettings(s),
        toTitle: () => this.toTitle(),
        sound: (k) => this.audio.ui(k),
      },
      this.settings,
    );
    this.input.touch = new TouchControls(root, () => this.togglePause());
    this.input.touch.setVisible(false);
    this.input.kb.attach(window);
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('resize', () => this.renderer.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.phase === 'playing') this.togglePause();
        this.save();
        this.audio.suspend(true);
      } else this.audio.suspend(false);
    });
    this.setupMouse(canvas);
    this.applySettings(this.settings);
  }

  async start(): Promise<void> {
    this.renderer.resize();
    this.menus.loading(0);
    void detectLayout();
    await Promise.all([this.assets.load((k) => this.menus.loading(k)), document.fonts?.ready]);
    setAvailableIcons(this.assets.loaded());
    this.hud.refreshIcons();
    this.menus.hasSave = this.saves.hasSave();
    const params = new URLSearchParams(location.search);
    this.phase = 'menu';
    this.menus.title();
    this.last = performance.now();
    requestAnimationFrame((t2) => this.frame(t2));
    if (params.has('bot')) {
      this.botMode = true;
      this.speed = Number(params.get('speed') ?? 6);
      this.newGame(true, Number(params.get('seed') ?? 1));
    }
  }

  private setupMouse(canvas: HTMLCanvasElement): void {
    let mx = 0;
    let my = 0;
    const aim = () => {
      const s = this.state;
      if (!s) return;
      const p = s.players[0];
      const w = this.renderer.toWorld(mx, my);
      const d = { x: w.x - p.pos.x, y: w.y - p.pos.y };
      const l = Math.hypot(d.x, d.y) || 1;
      this.input.mouse.dir = { x: d.x / l, y: d.y / l };
    };
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      mx = e.offsetX;
      my = e.offsetY;
      if (this.input.mouse.held) aim();
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || this.input.coop) return;
      mx = e.offsetX;
      my = e.offsetY;
      this.input.mouse.held = true;
      aim();
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.input.mouse.held = false;
      this.input.mouse.dir = null;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  applySettings(s: Settings): void {
    this.settings = s;
    saveSettings(s);
    this.audio.setVolumes(s.music, s.sfx);
    this.renderer.shakeEnabled = s.shake;
    if (s.quality !== 'auto') this.renderer.quality = s.quality;
  }

  newGame(coop: boolean, seed = (Math.random() * 2 ** 31) >>> 0): void {
    this.state = createGame(seed, coop);
    if (this.botMode) {
      this.state.players[0].ai = true;
      this.state.players[1].ai = true;
    }
    this.ai = [createMemory('lead'), createMemory('help')];
    this.input.coop = coop;
    this.input.reset();
    this.renderer.resetScene();
    this.menus.close();
    this.hud.show(true);
    this.input.touch?.setVisible(true);
    this.phase = 'playing';
    this.saveT = 0;
    this.save();
    this.hud.toast(t('toast.welcome'), 'good');
  }

  continueGame(): void {
    const r = this.saves.load();
    if (!r.ok) {
      this.hud.toast(t(r.reason === 'version' ? 'toast.loadVersion' : 'toast.loadCorrupt'), 'warn');
      this.menus.hasSave = false;
      this.menus.title();
      return;
    }
    this.state = r.state;
    if (r.fromBackup) this.hud.toast(t('toast.loadBackup'), 'warn');
    this.input.coop = r.state.coop;
    this.input.reset();
    this.ai = [createMemory('lead'), createMemory('help')];
    this.menus.close();
    this.hud.show(true);
    this.input.touch?.setVisible(true);
    this.phase = 'playing';
  }

  private save(): void {
    if (this.state && this.state.mode !== 'won' && this.state.mode !== 'lost' && !this.botMode) this.saves.save(this.state);
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.menus.pause();
    } else if (this.phase === 'paused') this.resume();
  }

  resume(): void {
    if (!this.state) return;
    this.menus.close();
    this.phase = 'playing';
    this.input.reset();
    this.last = performance.now();
  }

  private saveQuit(): void {
    this.save();
    this.toTitle();
  }

  private toTitle(): void {
    this.hud.show(false);
    this.input.touch?.setVisible(false);
    this.phase = 'menu';
    this.menus.hasSave = this.saves.hasSave();
    this.menus.title();
  }

  private setCourse(id: IslandKind | null): void {
    if (this.state) setTarget(this.state, id);
    this.resume();
  }

  private dockNearby(): void {
    const s = this.state;
    if (!s) return;
    const isl = dockableIsland(s);
    if (isl) {
      dockAt(s, isl.id);
      this.handleEvents(s.events.splice(0));
    }
    this.resume();
  }

  private frame(now: number): void {
    requestAnimationFrame((t2) => this.frame(t2));
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.trackFps(dt);
    this.menus.nav.poll();
    if (this.input.pausePressed() && (this.phase === 'playing' || this.phase === 'paused')) this.togglePause();
    const s = this.state;
    if (this.phase === 'playing' && s) {
      this.acc += dt * this.speed;
      let first = true;
      let steps = 0;
      const humanIntents = this.input.intents();
      while (this.acc >= CFG.step && steps < 12 * Math.max(1, this.speed)) {
        const intents = this.intentsFor(s, humanIntents, first);
        step(s, intents);
        this.handleEvents(s.events);
        first = false;
        this.acc -= CFG.step;
        steps++;
        if (this.phase !== 'playing') break;
      }
      if (this.acc > 1) this.acc = 0;
      this.saveT += dt;
      if (this.saveT > AUTOSAVE_EVERY) {
        this.saveT = 0;
        this.save();
      }
      this.hud.update(s, s.coop);
    }
    if (s && this.phase !== 'menu' && this.phase !== 'loading') {
      this.renderer.render(s, this.phase === 'playing' ? dt : dt * 0.2, this.phase === 'playing' ? this.hints : null);
    } else this.renderTitleBackdrop(dt);
    this.audio.update(this.phase === 'menu' ? null : s, now / 1000);
    this.input.endFrame();
  }

  /** Fond du menu : une vraie partie jouée par les deux IA (mode démo), vue de loin. */
  private renderTitleBackdrop(dt: number): void {
    if (this.phase === 'loading') {
      const g = this.renderer.g;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#0B3954';
      g.fillRect(0, 0, this.renderer.canvas.width, this.renderer.canvas.height);
      return;
    }
    if (!this.demo || this.demo.mode !== 'sea') {
      this.demo = createGame(DEMO_SEED + (this.demoRuns++ % 4), false);
      this.demo.players.forEach((p) => (p.ai = true));
      this.demoAi = [createMemory('lead'), createMemory('help')];
      for (let i = 0; i < 60 * 40; i++) this.stepDemo();
    }
    this.demoAcc += dt;
    while (this.demoAcc >= CFG.step) {
      this.stepDemo();
      this.demoAcc -= CFG.step;
    }
    this.renderer.render(this.demo, dt, null);
  }

  private stepDemo(): void {
    const d = this.demo!;
    const it = d.players.map((p, i) => think(d, p, this.demoAi[i]!));
    step(d, [it[0]!, it[1]!]);
    d.events.length = 0;
    d.players.forEach((p) => {
      p.hunger = Math.max(p.hunger, 60);
      p.thirst = Math.max(p.thirst, 60);
    });
  }

  private intentsFor(s: GameState, human: [Intent, Intent], first: boolean): [Intent, Intent] {
    const strip = (it: Intent): Intent => (first ? it : { ...it, action: false, consume: false, build: false });
    const out: Intent[] = s.players.map((p, i) => (p.ai ? think(s, p, this.ai[i]!) : strip(human[i]!)));
    return [out[0]!, out[1]!];
  }

  private hints: HintProvider = {
    hint: (p: Player) => {
      const s = this.state;
      if (!s) return null;
      if (p.task) return { key: '', text: t(p.task.kind === 'fish' ? 'hint.fishing' : 'hint.reviving'), progress: p.task.t / (p.task.kind === 'fish' ? CFG.fishing.time : CFG.player.reviveTime) };
      if (!p.hint) return null;
      if (p.ai && !s.coop) return null;
      const keys = !s.coop ? soloKeys() : p.id === 0 ? P1_KEYS : P2_KEYS;
      const ctx = contextAction(s, p);
      const label = this.input.lastDevice === 'pad' ? 'A' : this.input.touch?.active && p.id === 0 ? '' : keyLabel(keys.action[0]!);
      return { key: ctx?.run ? label : '', text: t(`hint.${p.hint}`) };
    },
  };

  private handleEvents(events: GameEvent[]): void {
    const s = this.state!;
    for (const e of events) {
      this.audio.play(e);
      this.renderer.onEvent(e, s);
      switch (e.type) {
        case 'collect': {
          const parts = (Object.keys(e.items) as ItemId[]).filter((k) => (e.items[k] ?? 0) > 0).map((k) => `+${e.items[k]} ${t(`item.${k}`)}`);
          const at = e.pos ?? s.players[e.p]!.pos;
          parts.forEach((txt, i) => this.renderer.floatText(at.x, at.y - 20 - i * 18, txt));
          break;
        }
        case 'toast':
          this.hud.toast(t(e.text), 'warn');
          break;
        case 'predatorAppear':
          this.hud.toast(t('toast.predator'), 'warn');
          break;
        case 'predatorFlee':
          this.hud.toast(t('toast.predatorFlee'), 'good');
          break;
        case 'discover':
          this.hud.toast(t('toast.discover', { island: t(`island.${e.island}`) }), 'good');
          break;
        case 'fragment':
          this.hud.toast(t('toast.fragment', { n: s.fragments.length }), 'good');
          this.save();
          break;
        case 'offer':
          this.hud.toast(t('toast.offer'), 'good');
          break;
        case 'down': {
          const name = t(`player.${e.p}`);
          this.hud.toast(t(e.p === 1 ? 'toast.downF' : 'toast.down', { name }), 'warn');
          break;
        }
        case 'revive':
          this.hud.toast(t('toast.revive', { name: t(`player.${e.p}`) }), 'good');
          break;
        case 'tileBroken':
          this.hud.toast(t('toast.tileBroken'), 'warn');
          break;
        case 'weather':
          if (e.kind === 'orage') this.hud.toast(t('toast.storm'), 'warn');
          break;
        case 'dock':
          this.menus.arrival(e.island);
          this.renderer.resetScene();
          this.save();
          break;
        case 'undock':
          this.renderer.resetScene();
          this.save();
          break;
        case 'openMap':
          if (!s.players[e.p]!.ai) {
            this.mapFor = e.p;
            this.phase = 'map';
            this.menus.map(s);
          }
          break;
        case 'win':
        case 'lose':
          this.phase = 'ended';
          this.saves.clear();
          this.menus.hideArrival();
          setTimeout(() => {
            this.hud.show(false);
            this.input.touch?.setVisible(false);
            this.menus.end(s);
          }, 1600);
          break;
        default:
          break;
      }
    }
    const night = s.dayTime > 0.78 || s.dayTime < 0.12;
    if (night && !this.wasNight && s.mode === 'sea') this.hud.toast(t('toast.night'), 'warn');
    this.wasNight = night;
    void this.mapFor;
  }

  private trackFps(dt: number): void {
    this.fpsT += dt;
    this.fpsFrames++;
    if (this.fpsT >= 1) {
      const fps = this.fpsFrames / this.fpsT;
      this.fpsT = 0;
      this.fpsFrames = 0;
      if (this.settings.quality === 'auto' && this.phase === 'playing') {
        if (fps < 42) this.slowSeconds++;
        else this.slowSeconds = Math.max(0, this.slowSeconds - 1);
        if (this.slowSeconds >= 3 && this.renderer.quality === 'high') {
          this.renderer.quality = 'low';
          this.slowSeconds = 0;
        }
      }
    }
  }
}
