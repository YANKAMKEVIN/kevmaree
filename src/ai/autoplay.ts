import { CFG } from '../config';
import { step } from '../sim/step';
import type { GameState } from '../sim/types';
import { createGame } from '../sim/world';
import { createMemory, think, type AiMemory } from './brain';

export interface BotRun {
  state: GameState;
  minutes: number;
  log: string[];
}

const LOGGED = new Set(['dock', 'undock', 'fragment', 'offer', 'build', 'win', 'lose', 'down', 'discover', 'predatorFlee', 'tileBroken']);

/**
 * Fait jouer une partie entière par deux IA (sans rendu) : sert au parcours complet automatisé.
 * `stopWhen` permet d'arrêter le bot à une étape précise (ex. première île) pour tester la suite.
 */
export function runBot(seed: number, opts: { maxMinutes?: number; state?: GameState; stopWhen?: (s: GameState) => boolean } = {}): BotRun {
  const s = opts.state ?? createGame(seed, true);
  s.players[0].ai = true;
  s.players[1].ai = true;
  const mem: [AiMemory, AiMemory] = [createMemory('lead'), createMemory('help')];
  const maxSteps = (opts.maxMinutes ?? 90) * 60 * 60;
  const log: string[] = [];
  let i = 0;
  for (; i < maxSteps && s.mode !== 'won' && s.mode !== 'lost' && !opts.stopWhen?.(s); i++) {
    const a = think(s, s.players[0], mem[0]);
    const b = think(s, s.players[1], mem[1]);
    step(s, [a, b]);
    for (const e of s.events) if (LOGGED.has(e.type)) log.push(`${Math.round(s.time)}s ${e.type} ${JSON.stringify(e).slice(0, 80)}`);
  }
  return { state: s, minutes: (i * CFG.step) / 60, log };
}
