import { describe, expect, it } from 'vitest';
import { add, angleDiff, approach, clamp, clampLen, dist, fromAngle, len, lerp, norm, sub } from '../../src/core/vec';

describe('vec', () => {
  it('opérations de base', () => {
    expect(add({ x: 1, y: 2 }, { x: 3, y: 4 })).toEqual({ x: 4, y: 6 });
    expect(sub({ x: 1, y: 2 }, { x: 3, y: 4 })).toEqual({ x: -2, y: -2 });
    expect(len({ x: 3, y: 4 })).toBe(5);
    expect(dist({ x: 0, y: 0 }, { x: 0, y: 7 })).toBe(7);
  });
  it('norm d’un vecteur nul reste nul', () => {
    expect(norm({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(len(norm({ x: 5, y: -2 }))).toBeCloseTo(1);
  });
  it('angleDiff reste dans [-π, π]', () => {
    expect(angleDiff(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2);
    expect(Math.abs(angleDiff(0, 10))).toBeLessThanOrEqual(Math.PI);
  });
  it('clamp, lerp, approach', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(lerp(0, 10, 0.25)).toBe(2.5);
    expect(approach(0, 10, 3)).toBe(3);
    expect(approach(10, 0, 3)).toBe(7);
    expect(approach(9, 10, 3)).toBe(10);
  });
  it('clampLen limite la norme', () => {
    expect(len(clampLen({ x: 10, y: 0 }, 2))).toBeCloseTo(2);
    expect(clampLen({ x: 1, y: 0 }, 2)).toEqual({ x: 1, y: 0 });
  });
  it('fromAngle', () => {
    const v = fromAngle(Math.PI / 2, 2);
    expect(v.x).toBeCloseTo(0);
    expect(v.y).toBeCloseTo(2);
  });
});
