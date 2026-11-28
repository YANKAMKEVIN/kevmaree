import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Audio } from '../../src/audio/audio';
import type { GameEvent } from '../../src/sim/types';
import { createGame } from '../../src/sim/world';

/**
 * Faux WebAudio : chaque paramètre vérifie ses valeurs (finies, et strictement positives pour une rampe
 * exponentielle, que le vrai navigateur refuse sinon), et on compte les sources démarrées.
 */
class FakeAudio {
  static last: FakeAudio | null = null;
  currentTime = 0;
  sampleRate = 4000;
  state: AudioContextState = 'running';
  destination = {};
  bad: string[] = [];
  starts: number[] = [];
  suspended = 0;
  resumed = 0;

  constructor() {
    FakeAudio.last = this;
  }

  private param(name: string, value = 0) {
    const check = (what: string, v: number, positive = false) => {
      if (!Number.isFinite(v) || (positive && v <= 0)) this.bad.push(`${name}.${what}(${v})`);
    };
    const p = {
      _v: value,
      get value() {
        return this._v;
      },
      set value(v: number) {
        check('value', v);
        this._v = v;
      },
      setValueAtTime: (v: number, t: number) => (check('setValueAtTime', v), check('t', t), p),
      linearRampToValueAtTime: (v: number, t: number) => (check('linearRamp', v), check('t', t), p),
      exponentialRampToValueAtTime: (v: number, t: number) => (check('expRamp', v, true), check('t', t), p),
      setTargetAtTime: (v: number, t: number, c: number) => (check('setTarget', v), check('t', t), check('c', c, true), p),
    };
    return p;
  }

  private node(params: Record<string, number> = {}) {
    const n: Record<string, unknown> = {
      connect: (to: unknown) => to,
      start: (at = this.currentTime) => this.starts.push(at),
      stop: () => undefined,
      type: '',
    };
    for (const [k, v] of Object.entries(params)) n[k] = this.param(k, v);
    return n;
  }

  createGain = () => this.node({ gain: 1 });
  createBiquadFilter = () => this.node({ frequency: 350, Q: 1 });
  createOscillator = () => this.node({ frequency: 440, detune: 0 });
  createBufferSource = () => ({ ...this.node(), buffer: null, loop: false });
  createBuffer = (_c: number, len: number) => {
    const data = new Float32Array(len);
    return { getChannelData: () => data };
  };
  suspend = async () => {
    this.suspended++;
    this.state = 'suspended';
  };
  resume = async () => {
    this.resumed++;
    this.state = 'running';
  };
}

beforeEach(() => {
  FakeAudio.last = null;
  vi.stubGlobal('window', { AudioContext: FakeAudio });
});
afterEach(() => vi.unstubAllGlobals());

const ALL_EVENTS = ['hookThrow', 'hookCatch', 'collect', 'build', 'splash', 'eat', 'hit', 'predatorAppear', 'predatorFlee', 'tileBroken', 'wave', 'thunder', 'fish', 'down', 'revive', 'discover', 'dock', 'offer', 'fragment', 'win', 'lose'];

describe('audio synthétisé', () => {
  it('reste muet et sans erreur tant qu’aucune interaction ne l’a débloqué', () => {
    const a = new Audio();
    a.update(createGame(1, false), 0);
    a.play({ type: 'win' } as GameEvent);
    a.ui('ok');
    a.setVolumes(0.1, 0.2);
    a.suspend(true);
    expect(FakeAudio.last).toBeNull();
    expect(a.musicVolume).toBe(0.1);
  });

  it('sans WebAudio dans le navigateur, unlock ne fait rien', () => {
    vi.stubGlobal('window', {});
    const a = new Audio();
    expect(() => a.unlock()).not.toThrow();
    a.update(null, 0);
  });

  it('chaque événement de jeu produit un son valide', () => {
    const a = new Audio();
    a.unlock();
    const ctx = FakeAudio.last!;
    for (const type of ALL_EVENTS) {
      const before = ctx.starts.length;
      a.play({ type, ok: true } as unknown as GameEvent);
      expect(ctx.starts.length, type).toBeGreaterThan(before);
    }
    for (const k of ['move', 'ok', 'back'] as const) a.ui(k);
    expect(ctx.bad).toEqual([]);
  });

  it('ambiance et musique suivent une partie entière (jour, nuit, orage, île) sans valeur invalide', () => {
    const a = new Audio();
    a.unlock();
    const ctx = FakeAudio.last!;
    const s = createGame(7, false);
    const moods = new Set<string>();
    for (const [kind, dayTime, mode] of [
      ['calme', 0.5, 'sea'],
      ['orage', 0.5, 'sea'],
      ['pluie', 0.9, 'sea'],
      ['brume', 0.05, 'island'],
    ] as const) {
      s.weather.kind = kind;
      s.weather.prev = kind;
      s.weather.blend = 1;
      s.dayTime = dayTime;
      s.mode = mode;
      for (let i = 0; i < 300; i++) {
        ctx.currentTime += 1 / 60;
        a.update(s, ctx.currentTime);
      }
      moods.add((a as unknown as { mood: string }).mood);
    }
    a.update(null, ctx.currentTime);
    expect(ctx.bad).toEqual([]);
    expect(moods).toEqual(new Set(['day', 'storm', 'night', 'island']));
    expect(ctx.starts.length).toBeGreaterThan(40);
  });

  it('après un à-coup, les notes en retard ne partent pas toutes en même temps', () => {
    const a = new Audio();
    a.unlock();
    const ctx = FakeAudio.last!;
    a.update(null, 0);
    const before = ctx.starts.length;
    ctx.currentTime += 10;
    a.update(null, ctx.currentTime);
    const late = ctx.starts.slice(before).filter((t) => t < ctx.currentTime);
    expect(late).toEqual([]);
    expect(ctx.starts.length - before).toBeLessThan(12);
  });

  it('volumes, mise en veille et reprise', () => {
    const a = new Audio();
    a.unlock();
    const ctx = FakeAudio.last!;
    a.setVolumes(0.3, 0.6);
    a.suspend(true);
    expect(ctx.suspended).toBe(1);
    a.unlock();
    expect(ctx.resumed).toBe(1);
    a.suspend(false);
    expect(ctx.resumed).toBe(2);
    expect(ctx.bad).toEqual([]);
  });
});
