import { describe, expect, it } from 'vitest';
import { runBot } from '../../src/ai/autoplay';

describe('parcours complet (bot)', () => {
  for (const seed of [1, 2, 3, 7, 42]) {
    it(`termine la partie du début à la fin (graine ${seed})`, () => {
      const r = runBot(seed, { maxMinutes: 90 });
      expect(r.state.mode, r.log.slice(-30).join('\n')).toBe('won');
      expect(r.state.fragments).toHaveLength(3);
      expect(r.minutes).toBeGreaterThan(8);
    });
  }
});
