import { ITEM_IDS, type GameState } from '../sim/types';

type Json = Record<string, unknown>;

const MODES = ['sea', 'island', 'won', 'lost'];

function isObj(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function vec(v: unknown): boolean {
  return isObj(v) && num(v.x) && num(v.y);
}

function player(v: unknown, id: number): boolean {
  return (
    isObj(v) &&
    v.id === id &&
    vec(v.pos) &&
    vec(v.vel) &&
    vec(v.facing) &&
    num(v.hunger) &&
    num(v.thirst) &&
    num(v.health) &&
    typeof v.state === 'string' &&
    num(v.downedT)
  );
}

/**
 * Validation structurelle après migration. Elle ne cherche pas à tout vérifier,
 * seulement ce qui ferait planter la simulation ou le rendu au premier pas :
 * nombres non finis (JSON transforme NaN en null), joueurs incomplets, île sans scène…
 */
export function validate(d: Json): d is Json & GameState {
  const inv = d.inv;
  const players = d.players;
  const raft = d.raft;
  if (!num(d.seed) || !num(d.time) || !num(d.dayTime) || !num(d.day)) return false;
  if (!MODES.includes(d.mode as string)) return false;
  if (!isObj(d.rng)) return false;
  if (!isObj(inv) || !ITEM_IDS.every((k) => num(inv[k]) && (inv[k] as number) >= 0)) return false;
  if (!Array.isArray(players) || players.length !== 2 || !players.every((p, i) => player(p, i))) return false;
  if (!isObj(raft) || !isObj(raft.tiles) || Object.keys(raft.tiles).length === 0 || !vec(raft.world) || !vec(raft.vel)) return false;
  if (!Array.isArray(d.islands) || !Array.isArray(d.debris) || !Array.isArray(d.fragments)) return false;
  if (!isObj(d.weather) || !isObj(d.predator) || !isObj(d.stats)) return false;
  if (d.mode === 'island' && !isObj(d.scene)) return false;
  return true;
}
