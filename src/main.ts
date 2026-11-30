import '@fontsource-variable/fraunces';
import '@fontsource-variable/nunito';
import './styles.css';
import { Game } from './game';
import { initNatif } from './native/natif';

declare global {
  interface Window {
    __kevmaree?: Game;
  }
}

const root = document.getElementById('app')!;
const game = new Game(root);
window.__kevmaree = game;
void game.start();

// Appli Android : bouton retour (voir src/native/retour.ts) et passage en arrière-plan.
initNatif({
  etatRetour: () => ({ phase: game.phase, ecran: game.menus.open ? game.menus.name : '', retourMenu: !!game.menus.nav.onBack }),
  retour: (a) => {
    if (a === 'pause') game.togglePause();
    else if (a === 'menu') game.menus.nav.onBack?.();
    else if (a === 'titre') game.root.querySelector<HTMLElement>('.screen-end [data-act=title]')?.click();
  },
  // La WebView ne prévient pas toujours la page (visibilitychange) : pause, sauvegarde et son
  // coupé ici aussi (onVisibility ne fait rien de plus s'il a déjà été appelé).
  veille: (active) => game.onVisibility(active),
});
