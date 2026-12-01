import type { GameState } from '../sim/types';

/**
 * Premier geste guidé (module pur, sans DOM) : tant que Lio n'a jamais lancé le grappin sur cet
 * appareil, on désigne le bouton Grappin (main fantôme, cible éclairée, reste assombri).
 * Le guidage s'efface pendant la charge et disparaît pour de bon au premier lancer.
 */
export type GuideTarget = 'hook';

/** Ce qu'il faut désigner maintenant, ou null. */
export function guideStep(s: GameState | null, done: boolean): GuideTarget | null {
  if (done || !s || s.mode !== 'sea') return null;
  const p = s.players[0];
  if (p.ai || p.state !== 'ok') return null;
  if (p.hook || p.hookCharge > 0 || p.buildSel !== null) return null;
  return 'hook';
}

/**
 * Le premier geste est fait : Lio a lancé le grappin. (Pas `stats.hooked` : ce compteur est celui
 * de l'équipe, et Maëlle, pilotée par l'ordinateur, repêche aussi.)
 */
export function guideLearned(s: GameState | null): boolean {
  return !!s && s.players[0].hook !== null;
}

/** Main fantôme (index pointé vers le haut), dessinée dans une boîte de 64 × 64 : le bout du doigt est en (29, 7). */
export const HAND_PATH =
  'M24 30V12a5 5 0 0110 0v14l12.6 3.2A6 6 0 0151 35.6L49 50a8 8 0 01-8 7H30.5a8 8 0 01-6.4-3.2L13.6 39.7a4.4 4.4 0 016.8-5.5L24 38z';
