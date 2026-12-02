import { describe, expect, it, vi } from 'vitest';
import { DemoBackdrop } from '../../src/app/demo';
import { EventRouter, isNight, type EventHost } from '../../src/app/events';
import { FixedStepper, frameDelta } from '../../src/app/loop';
import { PressBuffer } from '../../src/app/presses';
import { QualityGovernor } from '../../src/app/quality';
import { idleIntent, type Intent } from '../../src/sim/intent';
import { CFG } from '../../src/config';
import { Camera, onIsland } from '../../src/render/camera';
import type { GameEvent } from '../../src/sim/types';
import { game } from './helpers';
import { runBot } from '../../src/ai/autoplay';

describe('boucle à pas fixe', () => {
  it('joue autant de pas que le temps écoulé le permet et garde le reste', () => {
    const st = new FixedStepper(1 / 60);
    const n = st.advance(0.05, 1, () => true);
    expect(n).toBe(3);
    expect(st.acc).toBeCloseTo(0.05 - 3 / 60);
  });
  it('signale le premier pas de l’image uniquement', () => {
    const st = new FixedStepper(1 / 60);
    const firsts: boolean[] = [];
    st.advance(4 / 60 + 1e-9, 1, (f) => (firsts.push(f), true));
    expect(firsts).toEqual([true, false, false, false]);
  });
  it('la vitesse multiplie le nombre de pas', () => {
    const st = new FixedStepper(1 / 60);
    expect(st.advance(1 / 60 + 1e-9, 10, () => true)).toBe(10);
  });
  it('plafonne les pas par image et abandonne la dette après un gel', () => {
    const st = new FixedStepper(1 / 60, 12);
    expect(st.advance(5, 1, () => true)).toBe(12);
    expect(st.acc).toBe(0);
  });
  it('s’arrête quand le pas demande une interruption (pause, fin)', () => {
    const st = new FixedStepper(1 / 60);
    let calls = 0;
    expect(st.advance(0.1, 1, () => ++calls < 2)).toBe(2);
    st.reset();
    expect(st.acc).toBe(0);
  });
  it('frameDelta plafonne les sauts et refuse le négatif', () => {
    expect(frameDelta(1016, 1000)).toBeCloseTo(0.016);
    expect(frameDelta(60_000, 0)).toBe(0.1);
    expect(frameDelta(0, 10)).toBe(0);
  });
});

describe('régulateur de qualité', () => {
  const feed = (q: QualityGovernor, fps: number, seconds: number, active = true) => {
    let dropped = false;
    for (let i = 0; i < fps * seconds; i++) dropped = q.sample(1 / fps, active) || dropped;
    return dropped;
  };
  it('ne baisse pas la qualité à 60 i/s', () => {
    expect(feed(new QualityGovernor(), 60, 10)).toBe(false);
  });
  it('baisse après trois secondes lentes', () => {
    const q = new QualityGovernor();
    expect(feed(q, 30, 2)).toBe(false);
    expect(feed(q, 30, 1.2)).toBe(true);
    expect(q.fps).toBeLessThan(42);
  });
  it('une seconde rapide efface une seconde lente', () => {
    const q = new QualityGovernor();
    feed(q, 30, 2);
    feed(q, 60, 2);
    expect(feed(q, 30, 2)).toBe(false);
  });
  it('baisse en quelques secondes réelles même à 3 i/s', () => {
    const q = new QualityGovernor();
    // Temps réel entre images (Game.frame passe frameDelta(now, last, 1), pas le dt plafonné à 0,1 s).
    const dt = frameDelta(1000 / 3, 0, 1);
    let frames = 0;
    while (!q.sample(dt, true)) frames++;
    expect(frames * dt).toBeLessThan(4);
  });
  it('n’agit pas hors partie (menu, pause)', () => {
    expect(feed(new QualityGovernor(), 20, 10, false)).toBe(false);
  });
});

describe('caméra', () => {
  it('cadre le radeau en mer et reste dans les bornes de zoom', () => {
    const s = game();
    const cam = new Camera();
    cam.update(s, 1 / 60, 390, 844);
    expect(cam.zoom).toBeGreaterThanOrEqual(0.42);
    expect(cam.zoom).toBeLessThanOrEqual(1.5);
    expect(onIsland(s)).toBe(false);
  });
  it('se recadre net au changement de scène puis lisse', () => {
    const s = game();
    const cam = new Camera();
    cam.update(s, 1 / 60, 1280, 720);
    const t = { ...cam.aim(s, 1280, 720) };
    expect(cam.x).toBeCloseTo(t.x);
    s.players[0].pos.x += 400;
    cam.update(s, 1 / 60, 1280, 720);
    const want = cam.aim(s, 1280, 720).x;
    expect(cam.x).toBeGreaterThan(t.x);
    expect(cam.x).toBeLessThan(want);
  });
  it('sur une île, la caméra ne sort pas de la carte', () => {
    const r = runBot(1, { stopWhen: (st) => st.mode === 'island' });
    const s = r.state;
    expect(onIsland(s)).toBe(true);
    s.players[0].pos = { x: -5000, y: -5000 };
    s.players[1].pos = { x: -5000, y: -5000 };
    const cam = new Camera();
    cam.update(s, 1 / 60, 800, 600);
    const v = cam.view(800, 600);
    const sw = s.scene!.w * CFG.tile;
    expect(v.x0).toBeGreaterThanOrEqual(-1e-6);
    expect(v.x1).toBeLessThanOrEqual(Math.max(sw, v.x1 - v.x0) + 1e-6);
  });
  it('à la victoire, la caméra remonte vers le phare rallumé', () => {
    const s = runBot(3).state;
    expect(s.mode).toBe('won');
    expect(onIsland(s)).toBe(true);
    const t = new Camera().aim(s, 4000, 4000);
    expect(t.zoom).toBeLessThanOrEqual(1.1);
  });
  it('view réutilise le même objet (pas d’allocation par image)', () => {
    const cam = new Camera();
    expect(cam.view(100, 100)).toBe(cam.view(200, 200));
  });
});

describe('démo de l’écran titre', () => {
  it('avance une partie jouée par les IA sans jamais mourir de faim', () => {
    const d = new DemoBackdrop();
    const s = d.advance(0.016);
    expect(s.mode).toBe('sea');
    expect(s.players.every((p) => p.ai)).toBe(true);
    const t0 = s.time;
    for (let i = 0; i < 300; i++) d.advance(0.05);
    expect(d.state!.time).toBeGreaterThan(t0 + 10);
    expect(d.state!.players.every((p) => p.hunger >= 60 && p.thirst >= 60)).toBe(true);
  });
});

describe('routage des événements', () => {
  function host() {
    const h = {
      audio: { play: vi.fn() },
      renderer: { onEvent: vi.fn(), floatText: vi.fn(), resetScene: vi.fn() },
      hud: { toast: vi.fn() },
      menus: { arrival: vi.fn() },
      checkpoint: vi.fn(),
      openMap: vi.fn(),
      ended: vi.fn(),
    };
    return { h, router: new EventRouter(h as unknown as EventHost) };
  }

  it('chaque événement passe par le son et les particules', () => {
    const { h, router } = host();
    const s = game();
    router.handle(s, [{ type: 'thunder' }, { type: 'splash', pos: { x: 0, y: 0 } }]);
    expect(h.audio.play).toHaveBeenCalledTimes(2);
    expect(h.renderer.onEvent).toHaveBeenCalledTimes(2);
  });
  it('les étapes clés déclenchent une sauvegarde', () => {
    const { h, router } = host();
    const s = game();
    const evs: GameEvent[] = [{ type: 'fragment', island: 'palmes' }, { type: 'dock', island: 'palmes' }, { type: 'undock' }];
    router.handle(s, evs);
    expect(h.checkpoint).toHaveBeenCalledTimes(3);
    expect(h.menus.arrival).toHaveBeenCalledWith('palmes');
    expect(h.renderer.resetScene).toHaveBeenCalledTimes(2);
  });
  it('affiche un texte flottant par objet ramassé', () => {
    const { h, router } = host();
    router.handle(game(), [{ type: 'collect', p: 0, items: { bois: 2, fibre: 0, coco: 1 } }]);
    expect(h.renderer.floatText).toHaveBeenCalledTimes(2);
  });
  it('la carte ne s’ouvre que pour un humain', () => {
    const { h, router } = host();
    const s = game(1, false); // solo : Maëlle est une IA
    router.handle(s, [{ type: 'openMap', p: 1 }]);
    expect(h.openMap).not.toHaveBeenCalled();
    router.handle(s, [{ type: 'openMap', p: 0 }]);
    expect(h.openMap).toHaveBeenCalledTimes(1);
  });
  it('victoire et défaite terminent la partie', () => {
    const { h, router } = host();
    router.handle(game(), [{ type: 'win' }, { type: 'lose', reason: 'lose.both' }]);
    expect(h.ended).toHaveBeenCalledTimes(2);
  });
  it('prévient une seule fois à la tombée de la nuit', () => {
    const { h, router } = host();
    const s = game();
    s.dayTime = 0.5;
    router.reset(s);
    router.handle(s, []);
    expect(h.hud.toast).not.toHaveBeenCalled();
    s.dayTime = 0.8;
    router.handle(s, []);
    router.handle(s, []);
    expect(h.hud.toast).toHaveBeenCalledTimes(1);
  });
  it('reprendre une partie de nuit ne déclenche pas le message', () => {
    const { h, router } = host();
    const s = game();
    s.dayTime = 0.9;
    router.reset(s);
    router.handle(s, []);
    expect(h.hud.toast).not.toHaveBeenCalled();
    expect(isNight(0.05)).toBe(true);
    expect(isNight(0.5)).toBe(false);
  });
  it('messages d’alerte : Rôdeur, tempête, planche, chute et relève', () => {
    const { h, router } = host();
    router.handle(game(), [
      { type: 'predatorAppear' },
      { type: 'predatorFlee' },
      { type: 'weather', kind: 'orage' },
      { type: 'weather', kind: 'calme' },
      { type: 'tileBroken', pos: { x: 0, y: 0 } },
      { type: 'down', p: 1 },
      { type: 'down', p: 0 },
      { type: 'revive', p: 0 },
      { type: 'discover', island: 'recifs' },
      { type: 'offer', island: 'recifs' },
      { type: 'toast', text: 'toast.nothingToEat' },
    ]);
    expect(h.hud.toast).toHaveBeenCalledTimes(10);
    const texts = h.hud.toast.mock.calls.map((c) => c[0] as string);
    expect(texts.some((x) => x.includes('relève-la') || x.includes('Relève-la'))).toBe(true);
    expect(texts.every((x) => !x.startsWith('toast.'))).toBe(true);
  });
});

describe('tampon d’appuis (écrans 120 Hz)', () => {
  it('un appui pendant une image sans pas de simulation est joué à l’image suivante', () => {
    const b = new PressBuffer();
    const f1: [Intent, Intent] = [{ ...idleIntent(), action: true }, { ...idleIntent(), build: true }];
    b.apply(f1);
    b.settle(f1, false); // aucune étape jouée
    const f2: [Intent, Intent] = [idleIntent(), idleIntent()];
    b.apply(f2);
    expect(f2[0].action).toBe(true);
    expect(f2[1].build).toBe(true);
    b.settle(f2, true);
    const f3: [Intent, Intent] = [idleIntent(), idleIntent()];
    b.apply(f3);
    expect(f3[0].action).toBe(false);
  });
  it('un tapotement bref sur le grappin, tombé dans une image sans pas, n’est pas perdu', () => {
    const b = new PressBuffer();
    const f1: [Intent, Intent] = [{ ...idleIntent(), hook: true }, idleIntent()];
    b.apply(f1);
    b.settle(f1, false);
    const f2: [Intent, Intent] = [idleIntent(), idleIntent()];
    b.apply(f2);
    expect(f2[0].hook).toBe(true);
    b.settle(f2, true);
    const f3: [Intent, Intent] = [idleIntent(), idleIntent()];
    b.apply(f3);
    expect(f3[0].hook).toBe(false);
  });
  it('clear oublie les appuis gardés', () => {
    const b = new PressBuffer();
    const f: [Intent, Intent] = [{ ...idleIntent(), consume: true }, idleIntent()];
    b.settle(f, false);
    b.clear();
    const g: [Intent, Intent] = [idleIntent(), idleIntent()];
    b.apply(g);
    expect(g[0].consume).toBe(false);
  });
});
