import { CFG } from '../config';
import { int, pick, range, weighted } from '../core/rng';
import { angleDiff, approach, fromAngle } from '../core/vec';
import { breakTile, edgeKeys, isEdge, tileKeyAt } from './raft';
import type { GameState, Weather, WeatherKind } from './types';

export const TRANSITIONS: Record<WeatherKind, readonly (readonly [WeatherKind, number])[]> = {
  calme: [
    ['brise', 5],
    ['pluie', 2],
    ['brume', 2],
  ],
  brise: [
    ['calme', 3],
    ['pluie', 3],
    ['orage', 2],
  ],
  pluie: [
    ['brise', 3],
    ['orage', 3],
    ['calme', 2],
  ],
  orage: [
    ['pluie', 4],
    ['brise', 2],
  ],
  brume: [
    ['calme', 3],
    ['brise', 2],
  ],
};

export const WIND_STRENGTH: Record<WeatherKind, number> = {
  calme: 0.25,
  brise: 0.65,
  pluie: 0.55,
  orage: 1,
  brume: 0.15,
};

export function createWeather(seedDir: number): Weather {
  return {
    kind: 'calme',
    prev: 'calme',
    blend: 1,
    t: 0,
    duration: 70,
    windDir: seedDir,
    windTarget: seedDir,
    wind: WIND_STRENGTH.calme,
    waveT: 8,
    flash: 0,
  };
}

export function nextWeather(s: GameState): WeatherKind {
  // Pas d'orage le premier jour avant d'avoir une chance de s'installer.
  let options = TRANSITIONS[s.weather.kind];
  if (s.time < 240) options = options.filter(([k]) => k !== 'orage');
  if (options.length === 0) options = [['calme', 1]];
  return weighted(s.rng, options);
}

export function setWeather(s: GameState, kind: WeatherKind): void {
  const w = s.weather;
  w.prev = w.kind;
  w.kind = kind;
  w.blend = 0;
  w.t = 0;
  w.duration = range(s.rng, CFG.weather.minDuration, CFG.weather.maxDuration) * (kind === 'orage' ? 0.7 : 1);
  w.windTarget = w.windDir + range(s.rng, -1.2, 1.2);
  w.waveT = range(s.rng, CFG.weather.waveEveryMin, CFG.weather.waveEveryMax);
  s.events.push({ type: 'weather', kind });
}

/** Intensité 0..1 d'un type de météo en tenant compte du fondu. */
export function weatherAmount(w: Weather, kind: WeatherKind): number {
  return (w.kind === kind ? w.blend : 0) + (w.prev === kind ? 1 - w.blend : 0);
}

export function updateWeather(s: GameState, dt: number): void {
  const w = s.weather;
  w.t += dt;
  w.blend = Math.min(1, w.blend + dt / 6);
  w.flash = Math.max(0, w.flash - dt * 2.5);
  w.wind = approach(w.wind, WIND_STRENGTH[w.kind], dt * 0.08);
  const rot = w.kind === 'orage' ? 0.25 : 0.05;
  w.windDir += Math.max(-rot * dt, Math.min(rot * dt, angleDiff(w.windDir, w.windTarget)));
  if (w.t >= w.duration) setWeather(s, nextWeather(s));

  if (w.kind === 'orage' && w.blend > 0.5) {
    w.waveT -= dt;
    if (w.waveT <= 0) {
      w.waveT = range(s.rng, CFG.weather.waveEveryMin, CFG.weather.waveEveryMax);
      if (s.mode === 'sea') bigWave(s);
      if (s.mode === 'island') {
        w.flash = 1;
        s.events.push({ type: 'thunder' });
      }
    }
  }
}

/** Grosse vague d'orage : abîme des cases du bord et bouscule les joueurs qui s'y trouvent. */
export function bigWave(s: GameState): void {
  const w = s.weather;
  const dir = fromAngle(w.windDir + range(s.rng, -0.5, 0.5));
  w.flash = 1;
  s.events.push({ type: 'wave', dir });
  s.events.push({ type: 'thunder' });
  const edges = edgeKeys(s.raft.tiles);
  const n = Math.min(edges.length, int(s.rng, 1, 2));
  for (let i = 0; i < n; i++) {
    const k = pick(s.rng, edges);
    const t = s.raft.tiles[k];
    if (!t) continue;
    t.hp -= CFG.weather.waveDamage;
    if (t.hp <= 0 && Object.keys(s.raft.tiles).length > 1) breakTile(s, k);
    else if (t.hp <= 0) t.hp = 1;
  }
  for (const p of s.players) {
    if (p.state !== 'ok') continue;
    if (isEdge(s.raft.tiles, tileKeyAt(p.pos))) {
      p.vel.x += dir.x * 230;
      p.vel.y += dir.y * 230;
      p.pos.x += dir.x * 26;
      p.pos.y += dir.y * 26;
      p.task = null;
    }
  }
}
