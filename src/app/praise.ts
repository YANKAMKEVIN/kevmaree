import { t } from '../i18n/fr';
import { ISLAND_ORDER } from '../sim/islands';
import type { GameState } from '../sim/types';

/**
 * Fin de traversée (module pur) : titre qui varie d'une victoire à l'autre, phrase qui nomme la
 * performance, et ce qui attend le joueur, montré en dernier. L'échec reste court et dit pourquoi.
 */
export const WIN_TITLES = [
  'Le phare brille à nouveau',
  'Lumière sur la mer',
  'Cap tenu jusqu’au bout',
  'Le faisceau vous a trouvés',
  'Sauvés par la lumière',
  'La marée a cédé',
  'Phare rallumé',
  'Une voile répond au loin',
] as const;

/** Bilan d'une victoire, tenu dans le profil du joueur. */
export interface WinRecord {
  /** Nouvelle meilleure durée. */
  record: boolean;
  /** Meilleure durée connue (s), celle-ci comprise. */
  best: number | null;
  /** Traversées gagnées, celle-ci comprise. */
  wins: number;
}

export function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m} min ${String(s).padStart(2, '0')}`;
}

const pl = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** Titre de victoire : il change avec la partie (graine, durée, traversées gagnées). */
export function winTitle(s: GameState, wins = 1): string {
  const h = (Math.imul(s.seed | 0, 0x9e3779b1) ^ Math.imul(Math.floor(s.time), 0x85ebca6b) ^ Math.imul(wins, 0xc2b2ae35)) >>> 0;
  const k = ((h ^ (h >>> 15)) >>> 0) % WIN_TITLES.length;
  return WIN_TITLES[k]!;
}

/** Une phrase qui nomme ce que les naufragés ont fait (victoire) ou ce qui les a perdus (échec). */
export function performanceLine(s: GameState): string {
  if (s.mode === 'won') {
    const built = s.stats.built > 0 ? ` et ${pl(s.stats.built, 'construction', 'constructions')}` : '';
    return `Lio et Maëlle sont sauvés : phare rallumé en ${fmtTime(s.time)}, au jour ${s.day}, avec ${pl(s.stats.hooked, 'débris repêché', 'débris repêchés')}${built}.`;
  }
  return t(s.loseReason ?? 'lose.both');
}

/** La prochaine récompense, affichée en dernier. */
export function nextGoal(s: GameState, win: WinRecord | null): string {
  if (s.mode === 'won') {
    const nth = win && win.wins > 1 ? ` ${win.wins}ᵉ traversée réussie.` : '';
    if (!win || win.best === null) return `Prochain défi : rallumer le phare plus vite.${nth}`;
    if (win.record) return `Nouveau record : ${fmtTime(win.best)}. Saurez-vous faire mieux ?${nth}`;
    return `Record à battre : ${fmtTime(win.best)}.${nth}`;
  }
  const next = ISLAND_ORDER.find((id) => !s.islands.find((i) => i.id === id)?.done) ?? 'phare';
  const frags = s.fragments.length;
  const got = frags > 0 ? ` Vous aviez ${pl(frags, 'fragment', 'fragments')} sur 3.` : '';
  const name = t(`island.${next}`);
  return `Prochain cap : ${name.charAt(0).toLowerCase()}${name.slice(1)}.${got}`;
}
