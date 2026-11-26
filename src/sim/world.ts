import { seedDebris } from './debris';
import { CFG } from '../config';
import { createRng, range } from '../core/rng';
import { createIslands } from './islands';
import { emptyInventory } from './items';
import { createPlayer } from './players';
import { createPredator } from './predator';
import { createRaft } from './raft';
import { createWeather } from './weather';
import type { GameState } from './types';

export const STATE_VERSION = 1;

export function createGame(seed: number, coop: boolean): GameState {
  const rng = createRng(seed);
  const windDir = range(rng, 0, Math.PI * 2);
  const islands = createIslands(rng);
  const inv = emptyInventory();
  inv.bois = 2;
  inv.fibre = 1;
  inv.coco = 1;
  inv.eau = 1;
  const state: GameState = {
    version: STATE_VERSION,
    seed,
    rng,
    time: 0,
    dayTime: CFG.day.startAt,
    day: 1,
    mode: 'sea',
    coop,
    raft: { tiles: createRaft(), world: { x: 0, y: 0 }, vel: { x: 0, y: 0 }, target: null, bob: 0 },
    players: [createPlayer(0, false), createPlayer(1, !coop)],
    debris: [],
    debrisT: 0.3,
    predator: createPredator(),
    weather: createWeather(windDir),
    islands,
    scene: null,
    inv,
    fragments: [],
    stats: { hooked: 0, fish: 0, repelled: 0, built: 0, eaten: 0, revives: 0 },
    nextId: 1,
    loseReason: null,
    events: [],
  };
  seedDebris(state, CFG.debris.seed);
  return state;
}
