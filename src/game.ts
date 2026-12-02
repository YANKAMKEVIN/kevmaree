import { createMemory, think, type AiMemory } from './ai/brain';
import { DemoBackdrop } from './app/demo';
import { EventRouter } from './app/events';
import { createHints } from './app/hints';
import { FixedStepper, frameDelta } from './app/loop';
import { attachMouseAim } from './app/mouse';
import { PressBuffer } from './app/presses';
import { QualityGovernor } from './app/quality';
import { Audio } from './audio/audio';
import { CFG } from './config';
import { t } from './i18n/fr';
import { detectLayout } from './input/bindings';
import { InputManager } from './input/manager';
import { TouchControls } from './input/touch';
import { Assets } from './render/assets';
import { Renderer } from './render/renderer';
import { loadProfile, recordWin, saveProfile, type Profile } from './save/profile';
import { defaultStore, SaveManager, type KVStore } from './save/save';
import { idleIntent, type Intent } from './sim/intent';
import { dockableIsland, setTarget } from './sim/islands';
import { dockAt } from './sim/scenes';
import { step } from './sim/step';
import type { GameState, IslandKind } from './sim/types';
import { createGame } from './sim/world';
import { Hud } from './ui/hud';
import { setAvailableIcons } from './ui/dom';
import { GuideOverlay } from './ui/guide';
import { Menus } from './ui/menus';
import { loadSettings, saveSettings, type Settings } from './ui/settings';

type Phase = 'loading' | 'menu' | 'playing' | 'paused' | 'map' | 'ended';

const AUTOSAVE_EVERY = 30;

/** Chef d'orchestre : boucle à pas fixe, scènes, interface, son, sauvegarde. */
export class Game {
  readonly assets = new Assets();
  readonly renderer: Renderer;
  readonly input = new InputManager();
  readonly audio = new Audio();
  readonly store: KVStore = defaultStore();
  readonly saves = new SaveManager(this.store);
  /** Profil de l'appareil (premier geste appris, record) : lu et migré une fois au lancement. */
  readonly profile: Profile = loadProfile(this.store, this.saves.hasSave());
  readonly guide: GuideOverlay;
  readonly hud: Hud;
  readonly menus: Menus;
  settings: Settings = loadSettings();
  state: GameState | null = null;
  phase: Phase = 'loading';
  speed = 1;
  botMode = false;
  private readonly demo = new DemoBackdrop();
  private readonly stepper = new FixedStepper(CFG.step);
  private readonly governor = new QualityGovernor();
  private readonly presses = new PressBuffer();
  private readonly events: EventRouter;
  private readonly hints = createHints(this.input, () => this.state);
  private ai: [AiMemory, AiMemory] = [createMemory('lead'), createMemory('help')];
  /** Intentions réutilisées d'un pas à l'autre (pas d'allocation dans la boucle). */
  private readonly intents: [Intent, Intent] = [idleIntent(), idleIntent()];
  /** Intentions humaines sans appui, pour les pas suivants d'une même image (réutilisées). */
  private readonly held: [Intent, Intent] = [idleIntent(), idleIntent()];
  private last = 0;
  /** Image figée (tests de rendu) : la boucle ne simule ni ne redessine plus rien. */
  private frozen = false;
  private saveT = 0;
  private saveWarned = false;
  private readonly onFrame = (now: number) => this.frame(now);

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
    this.events = new EventRouter({
      audio: this.audio,
      renderer: this.renderer,
      hud: this.hud,
      menus: this.menus,
      checkpoint: () => this.save(),
      openMap: () => {
        this.phase = 'map';
        this.menus.map(this.state!);
      },
      ended: () => this.ended(),
    });
    this.input.touch = new TouchControls(root, () => this.togglePause());
    this.input.touch.setVisible(false);
    saveProfile(this.store, this.profile);
    this.guide = new GuideOverlay(root, this.profile, this.store);
    this.input.kb.attach(window);
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('resize', () => {
      this.renderer.resize();
      this.layoutBand();
      this.guide.place();
    });
    // Les commandes tactiles apparaissent au premier toucher (écouteur posé avant celui-ci).
    window.addEventListener('touchstart', () => this.layoutBand(), { once: true, passive: true });
    document.addEventListener('visibilitychange', () => this.onVisibility(document.hidden));
    attachMouseAim(canvas, this.input, (x, y) => this.renderer.toWorld(x, y), () => this.state);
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
    requestAnimationFrame(this.onFrame);
    if (params.has('bot')) {
      this.botMode = true;
      this.speed = Number(params.get('speed') ?? 6);
      this.newGame(true, Number(params.get('seed') ?? 1));
    }
  }

  /** Onglet caché : pause, sauvegarde et son coupé. Le navigateur suspend déjà requestAnimationFrame. */
  onVisibility(hidden: boolean): void {
    if (hidden) {
      if (this.phase === 'playing') this.togglePause();
      this.save();
      this.audio.suspend(true);
    } else {
      this.audio.suspend(false);
      this.last = performance.now();
    }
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
    this.enterGame(this.state);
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
    this.enterGame(r.state);
    if (r.fromBackup) this.hud.toast(t('toast.loadBackup'), 'warn');
  }

  /** Remise à zéro commune à une nouvelle partie et à une reprise. */
  private enterGame(s: GameState): void {
    this.input.coop = s.coop;
    this.input.absorbHeld();
    this.ai = [createMemory('lead'), createMemory('help')];
    this.stepper.reset();
    this.presses.clear();
    this.events.reset(s);
    this.renderer.resetScene();
    this.menus.close();
    this.hud.show(true);
    this.input.touch?.setVisible(true);
    this.layoutBand();
    this.phase = 'playing';
    this.saveT = 0;
    this.last = performance.now();
  }

  /**
   * Téléphone en portrait : la caméra cadre l'action entre la barre du haut et l'inventaire posé
   * au-dessus des commandes tactiles (sinon, sur un petit écran, l'inventaire cachait le radeau et
   * les naufragés). Ailleurs, tout l'écran.
   */
  private layoutBand(): void {
    const touch = this.root.querySelector<HTMLElement>('.touch.visible');
    const shown = !!touch && getComputedStyle(touch).display !== 'none';
    const portrait = this.renderer.h > this.renderer.w;
    if (!shown || !portrait) return this.renderer.setPlayBand(0, 0);
    const b = this.hud.playBand();
    this.renderer.setPlayBand(b.top, b.bottom);
  }

  private save(): void {
    const s = this.state;
    if (!s || s.mode === 'won' || s.mode === 'lost' || this.botMode) return;
    if (!this.saves.save(s) && !this.saveWarned) {
      this.saveWarned = true;
      this.hud.toast(t('toast.saveFailed'), 'warn');
    }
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
    this.input.absorbHeld();
    this.presses.clear();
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
      this.events.handle(s, s.events.splice(0));
    }
    this.resume();
  }

  private ended(): void {
    const s = this.state!;
    this.phase = 'ended';
    this.saves.clear();
    this.menus.hideArrival();
    let win = null;
    if (s.mode === 'won' && !this.botMode) {
      const record = recordWin(this.profile, s.time);
      saveProfile(this.store, this.profile);
      win = { record, best: this.profile.bestWin, wins: this.profile.wins };
    }
    setTimeout(() => {
      this.hud.show(false);
      this.input.touch?.setVisible(false);
      this.menus.end(s, win);
    }, 1600);
  }

  /**
   * Fige l'affichage sur une image reproductible de `s` à l'instant `time` (comparaison d'images
   * en e2e). La boucle continue de tourner mais ne touche plus au canvas jusqu'à `unfreeze()`.
   */
  freezeFrame(s: GameState, time = 0): void {
    this.frozen = true;
    this.renderer.still(s, time);
  }

  unfreeze(): void {
    this.frozen = false;
    this.last = performance.now();
  }

  private frame(now: number): void {
    requestAnimationFrame(this.onFrame);
    if (this.frozen) return;
    const dt = frameDelta(now, this.last);
    // Le régulateur compte en temps réel (plafond 1 s pour un retour d'onglet) : avec le dt plafonné
    // à 0,1 s de la simulation, un téléphone à 3 i/s mettait plus de 10 s à passer en qualité basse.
    const real = frameDelta(now, this.last, 1);
    this.last = now;
    if (this.governor.sample(real, this.settings.quality === 'auto' && this.phase === 'playing') && this.renderer.quality === 'high') {
      this.renderer.quality = 'low';
    }
    this.menus.nav.poll();
    // La touche pause ne fait qu'ouvrir la pause : la fermer (Échap, P, Start, B) revient au menu (MenuNav),
    // sinon le même appui fermait puis rouvrait la pause.
    if (this.input.pausePressed() && this.phase === 'playing') this.togglePause();
    const s = this.state;
    if (this.phase === 'playing' && s) {
      const human = this.input.intents();
      this.presses.apply(human);
      const steps = this.stepper.advance(dt, this.speed, (first) => {
        step(s, this.intentsFor(s, human, first));
        this.events.handle(s, s.events);
        return this.phase === 'playing';
      });
      this.presses.settle(human, steps > 0);
      this.saveT += dt;
      if (this.saveT > AUTOSAVE_EVERY) {
        this.saveT = 0;
        this.save();
      }
      this.hud.update(s, s.coop, this.input.lastDevice);
      if (this.hud.takeLayoutChange()) this.layoutBand();
    }
    this.guide.frame(s, this.phase === 'playing' && !this.botMode, !!this.input.touch?.active);
    if (s && this.phase !== 'menu' && this.phase !== 'loading') {
      this.renderer.render(s, this.phase === 'playing' ? dt : dt * 0.2, this.phase === 'playing' ? this.hints : null);
    } else this.renderTitleBackdrop(dt);
    this.audio.update(this.phase === 'menu' ? null : s, now / 1000);
    this.input.endFrame();
  }

  private renderTitleBackdrop(dt: number): void {
    if (this.phase === 'loading') {
      const g = this.renderer.g;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#0B3954';
      g.fillRect(0, 0, this.renderer.canvas.width, this.renderer.canvas.height);
      return;
    }
    this.renderer.render(this.demo.advance(dt), dt, null);
  }

  /** IA pour les joueurs pilotés, intentions humaines sinon ; les appuis ne comptent qu'au premier pas de l'image. */
  private intentsFor(s: GameState, human: [Intent, Intent], first: boolean): [Intent, Intent] {
    for (let i = 0; i < 2; i++) {
      const p = s.players[i]!;
      if (p.ai) {
        this.intents[i] = think(s, p, this.ai[i]!);
        continue;
      }
      const h = human[i]!;
      if (first) this.intents[i] = h;
      else {
        const k = this.held[i]!;
        k.move = h.move;
        k.aim = h.aim;
        k.hook = h.hook;
        k.action = k.consume = k.build = false;
        this.intents[i] = k;
      }
    }
    return this.intents;
  }
}
