import { describe, expect, it } from 'vitest';
import { createMemory, think } from '../../src/ai/brain';
import { CFG } from '../../src/config';
import { step } from '../../src/sim/step';
import { createGame } from '../../src/sim/world';

/**
 * Budget mobile : la simulation + les deux IA doivent tenir très largement dans une frame.
 * 60 pas/s ; on vise < 0,25 ms par pas en moyenne sur une machine de CI (marge x8 pour un téléphone moyen).
 */
describe('budget de performance', () => {
  it('un pas de simulation avec deux IA reste sous 0,25 ms en moyenne (meilleur lot)', () => {
    const s = createGame(11, false);
    s.players.forEach((p) => (p.ai = true));
    const mem = [createMemory('lead'), createMemory('help')];
    const tick = () => step(s, [think(s, s.players[0], mem[0]!), think(s, s.players[1], mem[1]!)]);
    for (let i = 0; i < 600; i++) tick(); // échauffement JIT
    // On mesure plusieurs lots et on garde le meilleur : sur une machine de CI partagée,
    // les autres processus ne font que ralentir, jamais accélérer, la mesure.
    const n = 60 * 20;
    let best = Infinity;
    for (let batch = 0; batch < 6; batch++) {
      const t0 = performance.now();
      for (let i = 0; i < n; i++) tick();
      best = Math.min(best, (performance.now() - t0) / n);
    }
    expect(best).toBeLessThan(0.25);
    expect(CFG.step).toBeCloseTo(1 / 60);
  });
});
