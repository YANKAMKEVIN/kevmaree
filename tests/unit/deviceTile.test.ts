// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { DeviceTile, fillTiled, tileSize, wrap } from '../../src/render/deviceTile';
import { fakeContext, installFakeCanvas, newLog, type CanvasLog } from './fakeCanvas';

let log: CanvasLog;
beforeEach(() => {
  log = newLog();
  installFakeCanvas(log);
});

/** Faux contexte dont la transformation courante est (a, 0, 0, d, e, f). */
function ctx(a: number, d: number, e: number, f: number, b = 0): CanvasRenderingContext2D {
  const g = fakeContext({ width: 800, height: 600 }, log);
  (g as unknown as { getTransform: () => object }).getTransform = () => ({ a, b, c: 0, d, e, f });
  return g;
}

describe('texture à l’échelle de l’écran', () => {
  it('taille de tuile arrondie et bornée', () => {
    expect(tileSize(512, 1)).toBe(512);
    expect(tileSize(512, 0.6 * 2)).toBe(614);
    expect(tileSize(512, 0.001)).toBe(8);
    expect(tileSize(900, 100)).toBe(4096);
  });

  it('reste positif', () => {
    expect(wrap(-1, 10)).toBe(9);
    expect(wrap(23, 10)).toBe(3);
    expect(wrap(-20, 10)).toBe(0);
  });

  it('la tuile n’est refaite que si sa taille change', () => {
    const t = new DeviceTile();
    const src = document.createElement('canvas');
    const g = ctx(1, 1, 0, 0);
    t.pattern(g, src, 300);
    t.pattern(g, src, 300);
    expect(t.rebuilds).toBe(1);
    t.pattern(g, src, 301);
    expect(t.rebuilds).toBe(2);
    expect(t.size).toBe(301);
  });

  it('remplit tout le canevas au pixel près, puis rend la transformation', () => {
    const t = new DeviceTile();
    const g = ctx(1.2, 1.2, 400.4, 300.2);
    expect(fillTiled(g, t, document.createElement('canvas'), 512, -100, 50, 0, 0)).toBe(true);
    expect(t.size).toBe(614);
    expect(log.calls.get('fillRect')).toBe(1);
    expect(log.calls.get('setTransform')).toBe(2);
    expect(log.bad).toEqual([]);
  });

  it('refuse une rotation ou une échelle non uniforme (dessin à l’ancienne)', () => {
    const t = new DeviceTile();
    const src = document.createElement('canvas');
    expect(fillTiled(ctx(1, 1, 0, 0, 0.1), t, src, 512, 0, 0, 0, 0)).toBe(false);
    expect(fillTiled(ctx(1, 2, 0, 0), t, src, 512, 0, 0, 0, 0)).toBe(false);
    expect(t.rebuilds).toBe(0);
  });
});
