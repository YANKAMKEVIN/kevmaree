import { ITEM_IDS, type GameState } from '../sim/types';
import { checksum } from './checksum';
import { migrate, SaveVersionError } from './migrations';

export interface KVStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export const SLOT = 'kevmaree.save';
export const BACKUP = 'kevmaree.save.bak';

interface Envelope {
  format: 'kevmaree';
  savedAt: number;
  sum: string;
  data: string;
}

export type LoadResult =
  | { ok: true; state: GameState; fromBackup: boolean }
  | { ok: false; reason: 'empty' | 'corrupt' | 'version' };

export function serialize(s: GameState, now = Date.now()): string {
  const { events: _events, ...rest } = s;
  const data = JSON.stringify(rest);
  const env: Envelope = { format: 'kevmaree', savedAt: now, sum: checksum(data), data };
  return JSON.stringify(env);
}

/** Validation structurelle minimale après migration. */
export function validate(d: Record<string, unknown>): d is Record<string, unknown> & GameState {
  const inv = d.inv as Record<string, unknown> | undefined;
  const players = d.players as unknown[] | undefined;
  const raft = d.raft as { tiles?: unknown } | undefined;
  return (
    typeof d.seed === 'number' &&
    typeof d.time === 'number' &&
    ['sea', 'island', 'won', 'lost'].includes(d.mode as string) &&
    !!inv &&
    ITEM_IDS.every((k) => typeof inv[k] === 'number' && Number.isFinite(inv[k] as number) && (inv[k] as number) >= 0) &&
    Array.isArray(players) &&
    players.length === 2 &&
    !!raft &&
    typeof raft.tiles === 'object' &&
    Object.keys(raft.tiles as object).length > 0
  );
}

export function deserialize(text: string): GameState {
  const env = JSON.parse(text) as Envelope;
  if (env.format !== 'kevmaree' || typeof env.data !== 'string') throw new Error('Format inconnu');
  if (checksum(env.data) !== env.sum) throw new Error('Somme de contrôle invalide');
  const migrated = migrate(JSON.parse(env.data) as Record<string, unknown>);
  if (!validate(migrated)) throw new Error('Sauvegarde invalide');
  const s = migrated as GameState;
  s.events = [];
  return s;
}

export class SaveManager {
  constructor(private store: KVStore) {}

  save(s: GameState): boolean {
    try {
      const prev = this.store.getItem(SLOT);
      if (prev) this.store.setItem(BACKUP, prev);
      this.store.setItem(SLOT, serialize(s));
      return true;
    } catch {
      return false; // stockage plein ou indisponible : on n'interrompt pas la partie
    }
  }

  load(): LoadResult {
    let raw: string | null = null;
    try {
      raw = this.store.getItem(SLOT);
    } catch {
      return { ok: false, reason: 'empty' };
    }
    if (!raw) return { ok: false, reason: 'empty' };
    try {
      return { ok: true, state: deserialize(raw), fromBackup: false };
    } catch (e) {
      if (e instanceof SaveVersionError) return { ok: false, reason: 'version' };
      const bak = this.store.getItem(BACKUP);
      if (bak) {
        try {
          return { ok: true, state: deserialize(bak), fromBackup: true };
        } catch {
          /* on tombe sur « corrupt » */
        }
      }
      return { ok: false, reason: 'corrupt' };
    }
  }

  hasSave(): boolean {
    try {
      return !!this.store.getItem(SLOT);
    } catch {
      return false;
    }
  }

  clear(): void {
    try {
      this.store.removeItem(SLOT);
      this.store.removeItem(BACKUP);
    } catch {
      /* ignoré */
    }
  }
}

export class MemoryStore implements KVStore {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

/** localStorage si disponible (navigation privée, iframe...), sinon mémoire. */
export function defaultStore(): KVStore {
  try {
    const k = '__kevmaree_test';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    return new MemoryStore();
  }
}
