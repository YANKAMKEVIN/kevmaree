import type { GameEvent, GameState } from '../sim/types';
import { weatherAmount } from '../sim/weather';

type Mood = 'day' | 'night' | 'storm' | 'island';

/** Gammes, notes fondamentales et tempos par humeur (constantes : rien n'est alloué à chaque image). */
const SCALES: Record<Mood, readonly number[]> = {
  day: [0, 2, 4, 7, 9, 12, 14, 16],
  island: [0, 2, 4, 7, 9, 12, 14, 16],
  night: [0, 3, 5, 7, 10, 12, 15],
  storm: [0, 1, 5, 7, 8, 12],
};
const ROOT: Record<Mood, number> = { day: 57, island: 60, night: 53, storm: 50 };
const TEMPO: Record<Mood, number> = { day: 0.34, island: 0.28, night: 0.5, storm: 0.24 };

/** Sons entièrement synthétisés (aucun fichier) : ambiance marine, météo, effets et musique douce. */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private sea!: GainNode;
  private seaFilter!: BiquadFilterNode;
  private wind!: GainNode;
  private windFilter!: BiquadFilterNode;
  private rainG!: GainNode;
  private noise!: AudioBuffer;
  private nextNote = 0;
  private step = 0;
  musicVolume = 0.55;
  sfxVolume = 0.8;
  private mood: Mood = 'day';

  /** À appeler sur une interaction utilisateur (politique d'autoplay des navigateurs). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume * 0.5;
    this.musicBus.connect(this.master);

    // Bruit brun réutilisable
    const len = ctx.sampleRate * 3;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
    const loop = (filter: BiquadFilterNode, gain: GainNode) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      src.connect(filter).connect(gain).connect(this.sfxBus);
      src.start();
    };
    this.seaFilter = ctx.createBiquadFilter();
    this.seaFilter.type = 'lowpass';
    this.seaFilter.frequency.value = 500;
    this.sea = ctx.createGain();
    this.sea.gain.value = 0.25;
    loop(this.seaFilter, this.sea);
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 800;
    this.windFilter.Q.value = 0.8;
    this.wind = ctx.createGain();
    this.wind.gain.value = 0;
    loop(this.windFilter, this.wind);
    // Pluie : bruit blanc filtré
    const white = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const wd = white.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    const rs = ctx.createBufferSource();
    rs.buffer = white;
    rs.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    this.rainG = ctx.createGain();
    this.rainG.gain.value = 0;
    rs.connect(hp).connect(this.rainG).connect(this.sfxBus);
    rs.start();
    this.nextNote = ctx.currentTime + 0.5;
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVolume = music;
    this.sfxVolume = sfx;
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(music * 0.5, this.ctx.currentTime, 0.1);
    this.sfxBus.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.1);
  }

  suspend(on: boolean): void {
    if (!this.ctx) return;
    if (on) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  /** Ambiance continue mise à jour à chaque image. */
  update(s: GameState | null, time: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (s) {
      const storm = weatherAmount(s.weather, 'orage');
      const rain = weatherAmount(s.weather, 'pluie') + storm;
      const swell = 0.5 + 0.5 * Math.sin(time * 0.6);
      this.sea.gain.setTargetAtTime(0.18 + swell * 0.12 + storm * 0.2, now, 0.3);
      this.seaFilter.frequency.setTargetAtTime(380 + swell * 260 + storm * 400, now, 0.3);
      this.wind.gain.setTargetAtTime(Math.max(0, s.weather.wind - 0.3) * 0.25, now, 0.5);
      this.windFilter.frequency.setTargetAtTime(600 + Math.sin(time * 0.37) * 250 + s.weather.wind * 500, now, 0.4);
      this.rainG.gain.setTargetAtTime(Math.min(1, rain) * 0.09, now, 0.5);
      const night = s.dayTime > 0.78 || s.dayTime < 0.12;
      this.mood = s.mode === 'island' ? 'island' : storm > 0.5 ? 'storm' : night ? 'night' : 'day';
    } else {
      this.sea.gain.setTargetAtTime(0.2, now, 0.5);
      this.wind.gain.setTargetAtTime(0.02, now, 0.5);
      this.rainG.gain.setTargetAtTime(0, now, 0.5);
      this.mood = 'day';
    }
    this.scheduleMusic();
  }

  /** Musique générative pentatonique : marimba + nappe, selon l'humeur. */
  private scheduleMusic(): void {
    const ctx = this.ctx!;
    const tempo = TEMPO[this.mood];
    // Après un à-coup (chargement, ramasse-miettes), on ne rattrape pas les notes en retard :
    // elles partiraient toutes en même temps.
    if (this.nextNote < ctx.currentTime) this.nextNote = ctx.currentTime + 0.05;
    while (this.nextNote < ctx.currentTime + 0.3) {
      const scale = SCALES[this.mood];
      const root = ROOT[this.mood];
      const bar = this.step % 16;
      if (bar === 0) this.pad(root - 12 + (Math.floor(this.step / 16) % 2 ? 5 : 0), this.nextNote, tempo * 16);
      const play = this.mood === 'storm' ? bar % 2 === 0 : (this.step * 7) % 5 !== 0 && Math.random() < 0.72;
      if (play) {
        const idx = Math.floor(((Math.sin(this.step * 1.7) + 1) / 2) * scale.length) % scale.length;
        this.pluck(root + scale[idx]!, this.nextNote, this.mood === 'night' ? 0.05 : 0.07);
      }
      if (this.mood === 'storm' && bar % 4 === 0) this.drum(this.nextNote);
      this.nextNote += tempo;
      this.step++;
    }
  }

  private freq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  private pluck(midi: number, at: number, vol: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o2.type = 'triangle';
    o.frequency.value = this.freq(midi);
    o2.frequency.value = this.freq(midi) * 4;
    const g2 = ctx.createGain();
    g2.gain.value = 0.12;
    o2.connect(g2).connect(g);
    o.connect(g).connect(this.musicBus);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, at + 1.1);
    o.start(at);
    o2.start(at);
    o.stop(at + 1.2);
    o2.stop(at + 1.2);
  }

  private pad(midi: number, at: number, dur: number): void {
    const ctx = this.ctx!;
    for (const iv of [0, 7, 16]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      o.type = 'sawtooth';
      o.frequency.value = this.freq(midi + iv);
      o.detune.value = (Math.random() - 0.5) * 12;
      o.connect(f).connect(g).connect(this.musicBus);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.018, at + dur * 0.3);
      g.gain.linearRampToValueAtTime(0, at + dur);
      o.start(at);
      o.stop(at + dur + 0.05);
    }
  }

  private drum(at: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(120, at);
    o.frequency.exponentialRampToValueAtTime(40, at + 0.25);
    g.gain.setValueAtTime(0.25, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    o.connect(g).connect(this.musicBus);
    o.start(at);
    o.stop(at + 0.32);
  }

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const at = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  private burst(dur: number, freq: number, vol: number, type: BiquadFilterType = 'lowpass', delay = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const at = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(at, Math.random() * 2);
    src.stop(at + dur + 0.02);
  }

  ui(kind: 'move' | 'ok' | 'back'): void {
    if (kind === 'move') this.tone(880, 990, 0.06, 'sine', 0.05);
    else if (kind === 'ok') {
      this.tone(660, 990, 0.1, 'triangle', 0.08);
      this.tone(990, 1320, 0.12, 'sine', 0.05, 0.06);
    } else this.tone(500, 330, 0.12, 'triangle', 0.06);
  }

  play(e: GameEvent): void {
    if (!this.ctx) return;
    switch (e.type) {
      case 'hookThrow':
        this.burst(0.25, 1800, 0.18, 'bandpass');
        break;
      case 'hookCatch':
        this.tone(320, 260, 0.12, 'triangle', 0.12);
        break;
      case 'collect':
        this.tone(880, 1320, 0.08, 'sine', 0.08);
        this.tone(1320, 1760, 0.1, 'sine', 0.05, 0.05);
        break;
      case 'build':
        for (let i = 0; i < 3; i++) this.tone(180, 120, 0.08, 'square', 0.06, i * 0.09);
        break;
      case 'splash':
        this.burst(0.5, 900, 0.35);
        break;
      case 'eat':
        this.burst(0.08, 2400, 0.12, 'bandpass');
        this.burst(0.08, 2000, 0.1, 'bandpass', 0.12);
        break;
      case 'hit':
        this.tone(140, 60, 0.2, 'square', 0.18);
        this.burst(0.15, 700, 0.25);
        break;
      case 'predatorAppear':
        this.tone(70, 45, 1.4, 'sawtooth', 0.12);
        break;
      case 'predatorFlee':
        this.tone(90, 160, 0.5, 'sawtooth', 0.08);
        break;
      case 'tileBroken':
        this.burst(0.6, 400, 0.4);
        this.tone(110, 50, 0.4, 'square', 0.12);
        break;
      case 'wave':
        this.burst(1.6, 600, 0.5);
        break;
      case 'thunder':
        this.burst(2.2, 220, 0.6, 'lowpass', 0.15);
        break;
      case 'fish':
        if (e.ok) {
          this.burst(0.3, 1200, 0.2);
          this.tone(700, 1050, 0.15, 'sine', 0.08, 0.1);
        }
        break;
      case 'down':
        this.tone(440, 220, 0.6, 'triangle', 0.14);
        break;
      case 'revive':
        [523, 659, 784].forEach((f, i) => this.tone(f, f, 0.18, 'sine', 0.08, i * 0.08));
        break;
      case 'discover':
      case 'dock':
        [392, 523, 659, 784].forEach((f, i) => this.tone(f, f * 1.01, 0.4, 'triangle', 0.07, i * 0.12));
        break;
      case 'offer':
      case 'fragment':
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, f, 0.8, 'sine', 0.08, i * 0.14));
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 1.6, 'sine', 0.1, i * 0.2));
        break;
      case 'lose':
        [392, 330, 262].forEach((f, i) => this.tone(f, f * 0.98, 1, 'triangle', 0.1, i * 0.3));
        break;
      default:
        break;
    }
  }
}
