/**
 * Bouton retour d'Android, sans dépendance au navigateur (testé tel quel). Il fait comme la
 * touche de retour des menus (Échap, B) : il revient au menu d'avant, ferme la pause ou la
 * carte ; en pleine partie il ouvre la pause au lieu de fermer l'appli ; depuis le bilan de fin
 * il revient au titre ; il ne quitte l'appli que depuis le titre.
 */
export type ActionRetour = 'quitter' | 'menu' | 'pause' | 'titre' | 'rien';

export interface EtatRetour {
  /** Phase du jeu : loading, menu, playing, paused, map, ended. */
  phase: string;
  /** Écran de menu affiché (title, modes, options, pause, map, end…), vide en pleine partie. */
  ecran: string;
  /** Le menu affiché a un retour (son bouton « Retour », Échap). */
  retourMenu: boolean;
}

export function actionRetour(e: EtatRetour): ActionRetour {
  if (e.phase === 'loading') return 'rien';
  if (e.phase === 'playing' && !e.ecran) return 'pause';
  if (e.retourMenu) return 'menu';
  if (e.ecran === 'title') return 'quitter';
  if (e.ecran === 'end') return 'titre';
  return 'rien';
}
