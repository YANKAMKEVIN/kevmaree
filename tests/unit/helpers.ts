import { idleIntent, type Intent } from '../../src/sim/intent';
import { step } from '../../src/sim/step';
import type { GameState } from '../../src/sim/types';
import { createGame } from '../../src/sim/world';

export function game(seed = 1, coop = true): GameState {
  const s = createGame(seed, coop);
  s.predator.timer = 1e9; // pas de Rôdeur sauf si un test le demande
  s.debris = []; // mer vide : chaque test place ses propres débris
  return s;
}

export function intent(over: Partial<Intent> = {}): Intent {
  return { ...idleIntent(), ...over };
}

export function run(s: GameState, seconds: number, a: Partial<Intent> = {}, b: Partial<Intent> = {}): void {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) step(s, [intent(a), intent(b)]);
}

export function stepOnce(s: GameState, a: Partial<Intent> = {}, b: Partial<Intent> = {}): void {
  step(s, [intent(a), intent(b)]);
}
