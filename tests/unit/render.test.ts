// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { runBot } from '../../src/ai/autoplay';
import { DemoBackdrop } from '../../src/app/demo';
import { Assets } from '../../src/render/assets';
import { darkness, goldenHour } from '../../src/render/atmosphere';
import { mix, PAL } from '../../src/render/palette';
import { Particles } from '../../src/render/particles';
import { Renderer } from '../../src/render/renderer';
import { createGame } from '../../src/sim/world';
import { installFakeCanvas, newLog, type CanvasLog } from './fakeCanvas';

let log: CanvasLog;

function renderer(w = 800, h = 450, dpr = 1): Renderer {
  Object.defineProperty(window, 'devicePixelRatio', { value: dpr, configurable: true });
  const canvas = document.createElement('canvas');
  canvas.getBoundingClientRect = () => ({ width: w, height: h, x: 0, y: 0, top: 0, left: 0, right: w, bottom: h, toJSON: () => ({}) }) as DOMRect;
  const r = new Renderer(canvas, new Assets());
  r.resize();
  return r;
}

beforeEach(() => {
  log = newLog();
  installFakeCanvas(log);
});

describe('rendu Canvas (faux contexte)', () => {
  it('dessine une partie entière jouée par les IA, en mer et sur les îles, sans aucune valeur NaN', () => {
    const r = renderer();
    const seen = new Set<string>();
    let n = 0;
    const hints = { hint: () => ({ key: 'E', text: 'Grappin', progress: 0.5 }) };
    const run = runBot(1, {
      maxMinutes: 90,
      stopWhen: (s) => {
        for (const e of s.events) r.onEvent(e, s);
        if (++n % 45 === 0) {
          seen.add(s.scene ? `île:${s.scene.islandId}` : 'mer');
          if (n === 45 * 200) r.quality = 'low';
          r.render(s, 1 / 60, n % 90 === 0 ? hints : null);
        }
        return false;
      },
    });
    expect(run.state.mode).toBe('won');
    r.render(run.state, 1 / 60, null);
    expect(log.bad.slice(0, 10)).toEqual([]);
    expect(seen.has('mer')).toBe(true);
    expect([...seen].filter((k) => k.startsWith('île:')).length).toBeGreaterThanOrEqual(4);
    expect(log.calls.get('drawImage') ?? 0).toBeGreaterThan(100);
    expect(log.texts).toContain('Grappin');
  }, 120_000);

  it('chaque météo, chaque état de naufragé et les textes flottants se dessinent sans faute', () => {
    const r = renderer();
    const s = createGame(6, true);
    r.render(s, 1 / 60, null);
    for (const kind of ['calme', 'brise', 'pluie', 'orage', 'brume'] as const) {
      s.weather.kind = s.weather.prev = kind;
      s.weather.blend = 1;
      s.weather.wind = kind === 'orage' ? 1 : 0.6;
      s.weather.flash = kind === 'orage' ? 1 : 0;
      for (const dayTime of [0.05, 0.18, 0.5, 0.75]) {
        s.dayTime = dayTime;
        s.players[0].state = 'down';
        s.players[1].state = 'swim';
        s.raft.vel = { x: 40, y: -30 };
        r.floatText(0, 0, '+2', '#fff');
        for (let i = 0; i < 4; i++) r.render(s, 1 / 30, null);
      }
    }
    r.shakeEnabled = false;
    r.render(s, 1 / 60, null);
    r.resetScene();
    expect(log.bad).toEqual([]);
    expect(log.texts).toContain('+2');
    expect(log.calls.get('createRadialGradient') ?? 0).toBeGreaterThan(0);
  });

  it('le fond de l’écran titre (démo) se dessine sans faute', () => {
    const r = renderer();
    const demo = new DemoBackdrop();
    for (let i = 0; i < 120; i++) r.render(demo.advance(1 / 60), 1 / 60, null);
    expect(log.bad).toEqual([]);
    expect(log.calls.get('fill') ?? 0).toBeGreaterThan(0);
  });

  it('le canvas est plafonné à 2 pixels physiques par pixel CSS (1 en qualité basse)', () => {
    const r = renderer(400, 300, 3);
    expect(r.dpr).toBe(2);
    expect(r.canvas.width).toBe(800);
    expect(r.canvas.height).toBe(600);
    r.quality = 'low';
    expect(r.dpr).toBe(1);
    expect(r.canvas.width).toBe(400);
    r.quality = 'high';
    expect(r.dpr).toBe(2);
  });

  it('un canvas sans taille (onglet caché, écran en cours de mise en page) ne casse rien', () => {
    const r = renderer(0, 0, 1);
    expect(r.w).toBe(1);
    expect(r.h).toBe(1);
    r.render(createGame(3, false), 1 / 60, null);
    expect(log.bad).toEqual([]);
  });

  it('toWorld est l’inverse de toScreen', () => {
    const r = renderer();
    r.render(createGame(5, true), 1 / 60, null);
    const [sx, sy] = r.toScreen(123, -45);
    const w = r.toWorld(sx, sy);
    expect(w.x).toBeCloseTo(123);
    expect(w.y).toBeCloseTo(-45);
  });

  it('bande cadrée (téléphone en portrait) : le radeau est centré entre le HUD et l’inventaire', () => {
    const r = renderer(400, 800);
    const s = createGame(5, true);
    r.render(s, 1 / 60, null);
    const full = r.toScreen(r.cam.x, r.cam.y);
    expect(full[1]).toBeCloseTo(400);
    r.setPlayBand(150, 550);
    r.render(s, 1 / 60, null);
    expect(r.centerY).toBe(350);
    expect(r.toScreen(r.cam.x, r.cam.y)[1]).toBeCloseTo(350);
    expect(r.screenPoint(r.cam.x, r.cam.y).y).toBeCloseTo(350);
    const [sx, sy] = r.toScreen(80, 60);
    expect(r.toWorld(sx, sy).y).toBeCloseTo(60);
    expect(log.bad).toEqual([]);
    // Bande absurde (trop basse, hors écran, NaN) : tout l'écran.
    for (const [a, b] of [[300, 340], [-10, 500], [100, 900], [Number.NaN, 500]] as const) {
      r.setPlayBand(a, b);
      expect(r.centerY).toBe(400);
    }
  });

  it('les textures de secours ne sont générées qu’une fois', () => {
    const r = renderer();
    const s = createGame(2, false);
    r.render(s, 1 / 60, null);
    const before = log.calls.get('putImageData') ?? 0;
    for (let i = 0; i < 30; i++) r.render(s, 1 / 60, null);
    expect(log.calls.get('putImageData') ?? 0).toBe(before);
  });
});

describe('palette et lumière', () => {
  it('mix mélange deux couleurs', () => {
    expect(mix('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mix('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mix(PAL.ocean, PAL.ocean, 0.3)).toBe(PAL.ocean.toLowerCase());
  });

  it('nuit noire à minuit, plein jour à midi, transitions continues', () => {
    expect(darkness(0)).toBe(1);
    expect(darkness(0.5)).toBe(0);
    expect(darkness(0.95)).toBe(1);
    for (let t = 0; t < 1; t += 0.001) expect(Math.abs(darkness(t + 0.001) - darkness(t))).toBeLessThan(0.02);
  });

  it('l’heure dorée culmine à l’aube et au crépuscule', () => {
    expect(goldenHour(0.18)).toBe(1);
    expect(goldenHour(0.74)).toBe(1);
    expect(goldenHour(0.45)).toBe(0);
  });
});

describe('particules', () => {
  it('pool fixe : on ne dépasse jamais sa taille, et elles meurent', () => {
    const p = new Particles(10);
    p.burst(0, 0, 50, '#fff');
    let alive = 0;
    const g = { calls: 0 } as unknown as CanvasRenderingContext2D;
    const ctx = new Proxy(g, { get: (t, k) => (k in t ? t[k as never] : () => undefined), set: () => true });
    p.draw(ctx);
    alive = (p as unknown as { pool: { alive: boolean }[] }).pool.filter((q) => q.alive).length;
    expect(alive).toBe(10);
    for (let i = 0; i < 200; i++) p.update(1 / 60);
    alive = (p as unknown as { pool: { alive: boolean }[] }).pool.filter((q) => q.alive).length;
    expect(alive).toBe(0);
  });

  it('en qualité basse, le budget réduit le nombre de particules', () => {
    const p = new Particles(1000);
    p.budget = 0.4;
    p.burst(0, 0, 500, '#fff');
    const alive = (p as unknown as { pool: { alive: boolean }[] }).pool.filter((q) => q.alive).length;
    expect(alive).toBeLessThan(320);
    expect(alive).toBeGreaterThan(120);
    p.text(0, 0, '+1');
    p.ring(0, 0, 10);
    p.clear();
    expect((p as unknown as { pool: { alive: boolean }[] }).pool.some((q) => q.alive)).toBe(false);
  });
});

describe('sillage du prédateur (tampon circulaire)', () => {
  it('garde les 22 dernières positions espacées de plus de 6 px, la plus récente en tête', async () => {
    const { PredatorTrail } = await import('../../src/render/seaProps');
    const tr = new PredatorTrail();
    const p = { x: 0, y: 0 };
    tr.update(0, 0, false);
    tr.update(3, 0, false); // trop près : ignorée
    expect(tr.length).toBe(1);
    for (let i = 1; i <= 30; i++) tr.update(i * 10, 0, false);
    expect(tr.length).toBe(22);
    expect(tr.point(0, p).x).toBe(300);
    expect(tr.point(21, p).x).toBe(90);
    tr.update(500, 5, true); // prédateur absent : le sillage repart de zéro
    expect(tr.length).toBe(1);
    expect(tr.point(0, p)).toEqual({ x: 500, y: 5 });
    tr.clear();
    expect(tr.length).toBe(0);
  });
});

describe('image figée (comparaisons de rendu)', () => {
  function seeded(seed: number): () => number {
    let a = seed;
    return () => {
      a = (a * 1103515245 + 12345) % 2147483648;
      return a / 2147483648;
    };
  }

  it('still() dessine la même suite d’appels à chaque fois, quel que soit l’historique', () => {
    const r = renderer();
    const s = createGame(77, true);
    s.weather.kind = s.weather.prev = 'orage';
    s.dayTime = 0.92;
    const random = Math.random;
    r.render(s, 1 / 60, null); // caches (radeau, textures) construits une fois pour toutes
    try {
      Math.random = seeded(5);
      log.calls.clear();
      r.still(s, 2);
      const first = JSON.stringify([...log.calls.entries()]);
      // Historique différent : des images vivantes, des secousses, des particules.
      for (let i = 0; i < 30; i++) r.render(s, 1 / 60, null);
      r.shake = 1;
      r.particles.burst(0, 0, 50, '#fff');
      log.calls.clear();
      Math.random = seeded(5);
      r.still(s, 2);
      expect(JSON.stringify([...log.calls.entries()])).toBe(first);
      expect(r.shake).toBe(0);
    } finally {
      Math.random = random;
    }
    expect(log.bad).toEqual([]);
  });
});
