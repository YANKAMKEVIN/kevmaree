import type { KVStore } from './save';

/**
 * Profil du joueur sur cet appareil, à part de la partie (qui s'efface à la fin d'une traversée) :
 * premier geste déjà appris et meilleure traversée gagnée. Format versionné, migré à la lecture.
 */
export const PROFILE_KEY = 'kevmaree.profil';
export const PROFILE_VERSION = 1;

export interface Profile {
  version: typeof PROFILE_VERSION;
  /** Le grappin a déjà été lancé une fois : la main fantôme ne revient plus. */
  guideDone: boolean;
  /** Traversées gagnées. */
  wins: number;
  /** Durée (s) de la traversée gagnée la plus rapide, ou null. */
  bestWin: number | null;
}

const fresh = (): Profile => ({ version: PROFILE_VERSION, guideDone: false, wins: 0, bestWin: null });

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/**
 * Reconstruit un profil sûr depuis n'importe quel contenu stocké.
 * Version 0 = aucun profil (jeu 1.1 et avant) : une traversée déjà enregistrée prouve que le
 * joueur connaît le grappin, la main ne lui est donc pas montrée. Le profil migré est écrit tout
 * de suite (`Game.start`) : la sauvegarde posée au début d'une partie ne compte plus ensuite.
 */
export function migrateProfile(raw: unknown, hasSave: boolean): Profile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...fresh(), guideDone: hasSave };
  const d = raw as Record<string, unknown>;
  return {
    version: PROFILE_VERSION,
    guideDone: d.guideDone === true,
    wins: Math.floor(num(d.wins) ?? 0),
    bestWin: num(d.bestWin),
  };
}

export function loadProfile(store: KVStore, hasSave: boolean): Profile {
  let raw: unknown = null;
  try {
    const text = store.getItem(PROFILE_KEY);
    raw = text ? (JSON.parse(text) as unknown) : null;
  } catch {
    raw = null;
  }
  return migrateProfile(raw, hasSave);
}

/** Enregistre le profil ; false si le stockage refuse (le jeu continue). */
export function saveProfile(store: KVStore, p: Profile): boolean {
  try {
    store.setItem(PROFILE_KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

/** Note une victoire : renvoie vrai si c'est un nouveau record de durée. */
export function recordWin(p: Profile, seconds: number): boolean {
  p.wins += 1;
  const record = p.bestWin === null || seconds < p.bestWin;
  if (record) p.bestWin = seconds;
  return record;
}
