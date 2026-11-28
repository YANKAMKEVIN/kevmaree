import { CFG } from '../config';
import { dist, len } from '../core/vec';
import { idleIntent, type Intent } from '../sim/intent';
import type { GameState, Player } from '../sim/types';
import { islandBrain } from './islandBrain';
import type { AiMemory, Ctx, Role } from './nav';
import { seaBrain } from './seaBrain';

export type { AiMemory, Role } from './nav';

export function createMemory(role: Role): AiMemory {
  return { role, stuckT: 0, lastPos: { x: 0, y: 0 }, sideStep: 0, islandT: 0, wanderT: 0 };
}

/** Calcule l'intention d'un joueur piloté par l'IA. */
export function think(s: GameState, p: Player, m: AiMemory): Intent {
  const c: Ctx = { s, p, m, it: idleIntent() };
  if (p.state === 'down' || s.mode === 'won' || s.mode === 'lost') return c.it;
  if (s.mode === 'sea') seaBrain(c);
  else islandBrain(c);
  if (s.mode !== 'island') m.islandT = 0;

  // Anti-blocage : si on veut bouger mais qu'on n'avance pas, on contourne.
  const moved = dist(p.pos, m.lastPos);
  if (len(c.it.move) > 0.5 && moved < 0.4) m.stuckT += CFG.step;
  else m.stuckT = Math.max(0, m.stuckT - CFG.step * 2);
  if (m.stuckT > 0.6) {
    m.sideStep = 0.5;
    m.stuckT = 0;
  }
  m.sideStep = Math.max(0, m.sideStep - CFG.step);
  m.lastPos = { ...p.pos };
  return c.it;
}
