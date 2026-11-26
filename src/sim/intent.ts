import type { Vec } from '../core/vec';

/** Intention d'un joueur pour un pas de simulation (indépendante du périphérique). */
export interface Intent {
  move: Vec;
  /** Direction de visée explicite (stick droit, souris) ou null pour viser devant soi. */
  aim: Vec | null;
  /** Grappin maintenu (charge) ; relâché = lancer. */
  hook: boolean;
  /** Fronts montants (pressé pendant ce pas). */
  action: boolean;
  consume: boolean;
  build: boolean;
}

export const idleIntent = (): Intent => ({
  move: { x: 0, y: 0 },
  aim: null,
  hook: false,
  action: false,
  consume: false,
  build: false,
});
