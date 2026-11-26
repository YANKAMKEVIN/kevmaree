import '@fontsource-variable/fraunces';
import '@fontsource-variable/nunito';
import './styles.css';
import { Game } from './game';

declare global {
  interface Window {
    __kevmaree?: Game;
  }
}

const root = document.getElementById('app')!;
const game = new Game(root);
window.__kevmaree = game;
void game.start();
