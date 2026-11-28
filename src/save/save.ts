import type { GameState } from '../sim/types';
import { checksum } from './checksum';
import { migrate, SaveVersionError } from './migrations';
import { validate } from './validate';

export { validate } from './validate';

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

function envelope(text: string): Envelope {
  const env = JSON.parse(text) as Partial<Envelope> | null;
  if (!env || typeof env !== 'object' || env.format !== 'kevmaree' || typeof env.data !== 'string') throw new Error('Format inconnu');
  if (checksum(env.data) !== env.sum) throw new Error('Somme de contrôle invalide');
  return env as Envelope;
}

/** Vrai si le texte est une enveloppe Kevmarée intacte (format et somme de contrôle), sans la migrer. */
export function isIntact(text: string | null): boolean {
  if (!text) return false;
  try {
    envelope(text);
    return true;
  } catch {
    return false;
  }
}

export function deserialize(text: string): GameState {
  const env = envelope(text);
  const data = JSON.parse(env.data) as unknown;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Sauvegarde invalide');
  const migrated = migrate(data as Record<string, unknown>);
  if (!validate(migrated)) throw new Error('Sauvegarde invalide');
  const s = migrated as GameState;
  s.events = [];
  return s;
}

export class SaveManager {
  constructor(private store: KVStore) {}

  /**
   * Écrit la partie. L'ancienne sauvegarde devient la copie de secours, mais seulement si elle est intacte :
   * une sauvegarde abîmée n'écrase jamais une bonne copie. Si le stockage est plein, on libère la copie
   * de secours et on réessaie une fois. Ne lève jamais d'exception : renvoie false en cas d'échec.
   */
  save(s: GameState): boolean {
    let text: string;
    try {
      text = serialize(s);
    } catch {
      return false;
    }
    try {
      const prev = this.store.getItem(SLOT);
      if (isIntact(prev)) this.store.setItem(BACKUP, prev!);
    } catch {
      /* rotation impossible : on tente quand même l'écriture principale */
    }
    try {
      this.store.setItem(SLOT, text);
      return true;
    } catch {
      try {
        this.store.removeItem(BACKUP);
        this.store.setItem(SLOT, text);
        return true;
      } catch {
        return false; // stockage plein ou indisponible : on n'interrompt pas la partie
      }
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
      let bak: string | null = null;
      try {
        bak = this.store.getItem(BACKUP);
      } catch {
        /* stockage devenu indisponible */
      }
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
