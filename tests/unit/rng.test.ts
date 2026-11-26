import { describe, expect, it } from 'vitest';
import { chance, createRng, hashString, int, next, pick, range, weighted } from '../../src/core/rng';

describe('rng', () => {
  it('est déterministe pour une même graine', () => {
    const a = createRng(123);
    const b = createRng(123);
    for (let i = 0; i < 100; i++) expect(next(a)).toBe(next(b));
  });
  it('produit des valeurs dans [0,1)', () => {
    const r = createRng(9);
    for (let i = 0; i < 2000; i++) {
      const x = next(r);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
  it('int couvre les bornes incluses', () => {
    const r = createRng(5);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(int(r, 1, 3));
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });
  it('range respecte les bornes', () => {
    const r = createRng(2);
    for (let i = 0; i < 200; i++) {
      const x = range(r, -5, 5);
      expect(x).toBeGreaterThanOrEqual(-5);
      expect(x).toBeLessThan(5);
    }
  });
  it('weighted respecte les poids', () => {
    const r = createRng(77);
    let a = 0;
    for (let i = 0; i < 4000; i++) if (weighted(r, [['a', 9], ['b', 1]] as const) === 'a') a++;
    expect(a / 4000).toBeGreaterThan(0.85);
  });
  it('pick refuse un tableau vide', () => {
    expect(() => pick(createRng(1), [])).toThrow();
  });
  it('chance(0) et chance(1)', () => {
    const r = createRng(1);
    expect(chance(r, 0)).toBe(false);
    expect(chance(r, 1)).toBe(true);
  });
  it('hashString est stable et discriminant', () => {
    expect(hashString('palmes')).toBe(hashString('palmes'));
    expect(hashString('palmes')).not.toBe(hashString('recifs'));
  });
  it('une graine 0 reste utilisable', () => {
    const r = createRng(0);
    expect(next(r)).not.toBe(next(r));
  });
});
