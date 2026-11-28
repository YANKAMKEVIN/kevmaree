import { createMemory, think, type AiMemory } from '../ai/brain';
import { CFG } from '../config';
import { step } from '../sim/step';
import type { GameState } from '../sim/types';
import { createGame } from '../sim/world';

const DEMO_SEED = 9001;

/** Fond de l'écran titre : une vraie partie jouée par les deux IA, qui ne meurt jamais. */
export class DemoBackdrop {
  state: GameState | null = null;
  private ai: AiMemory[] = [];
  private acc = 0;
  private runs = 0;

  /** Fait avancer la démo de `dt` secondes et renvoie l'état à afficher. */
  advance(dt: number): GameState {
    if (!this.state || this.state.mode !== 'sea') {
      this.state = createGame(DEMO_SEED + (this.runs++ % 4), false);
      this.state.players.forEach((p) => (p.ai = true));
      this.ai = [createMemory('lead'), createMemory('help')];
      // On démarre la démo un peu plus loin pour montrer un radeau déjà agrandi.
      for (let i = 0; i < 60 * 40; i++) this.tick();
    }
    this.acc += dt;
    while (this.acc >= CFG.step) {
      this.tick();
      this.acc -= CFG.step;
    }
    return this.state;
  }

  private tick(): void {
    const d = this.state!;
    step(d, [think(d, d.players[0], this.ai[0]!), think(d, d.players[1], this.ai[1]!)]);
    d.events.length = 0;
    for (const p of d.players) {
      p.hunger = Math.max(p.hunger, 60);
      p.thirst = Math.max(p.thirst, 60);
    }
  }
}
