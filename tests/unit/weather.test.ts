import { describe, expect, it } from 'vitest';
import { CFG } from '../../src/config';
import { bigWave, nextWeather, setWeather, TRANSITIONS, updateWeather, weatherAmount, WIND_STRENGTH } from '../../src/sim/weather';
import type { WeatherKind } from '../../src/sim/types';
import { game } from './helpers';

describe('météo', () => {
  it('toutes les transitions mènent vers des états connus', () => {
    for (const [from, list] of Object.entries(TRANSITIONS)) {
      expect(list.length).toBeGreaterThan(0);
      for (const [to] of list) expect(Object.keys(WIND_STRENGTH)).toContain(to);
      expect(list.some(([to]) => to === from)).toBe(false);
    }
  });
  it('change au bout de sa durée', () => {
    const s = game();
    s.weather.duration = 1;
    for (let i = 0; i < 90; i++) updateWeather(s, CFG.step);
    expect(s.events.some((e) => e.type === 'weather')).toBe(true);
    expect(s.weather.kind).not.toBe('calme');
  });
  it('pas d’orage pendant les premières minutes', () => {
    const s = game();
    s.weather.kind = 'brise';
    for (let i = 0; i < 300; i++) expect(nextWeather(s)).not.toBe('orage');
  });
  it('visite tous les états sur une longue partie', () => {
    const s = game();
    s.time = 1000;
    const seen = new Set<WeatherKind>();
    for (let i = 0; i < 400; i++) {
      setWeather(s, nextWeather(s));
      seen.add(s.weather.kind);
    }
    expect(seen.size).toBe(5);
  });
  it('le fondu progresse et les intensités se complètent', () => {
    const s = game();
    setWeather(s, 'pluie');
    expect(weatherAmount(s.weather, 'pluie')).toBe(0);
    for (let i = 0; i < 60 * 3; i++) updateWeather(s, CFG.step);
    const a = weatherAmount(s.weather, 'pluie');
    expect(a).toBeGreaterThan(0.3);
    expect(a + weatherAmount(s.weather, 'calme')).toBeCloseTo(1);
  });
  it('le vent tend vers la force de la météo', () => {
    const s = game();
    setWeather(s, 'orage');
    s.weather.duration = 1e9;
    for (let i = 0; i < 60 * 30; i++) updateWeather(s, CFG.step);
    expect(s.weather.wind).toBeGreaterThan(0.8);
  });
  it('une grosse vague abîme le bord et bouscule', () => {
    const s = game();
    const p = s.players[0];
    p.pos = { x: 64, y: 0 };
    bigWave(s);
    const hpSum = Object.values(s.raft.tiles).reduce((a, t) => a + t.hp, 0);
    expect(hpSum).toBeLessThan(900);
    expect(Math.hypot(p.vel.x, p.vel.y)).toBeGreaterThan(100);
    expect(s.events.some((e) => e.type === 'wave')).toBe(true);
  });
});
