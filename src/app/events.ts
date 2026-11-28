import type { Audio } from '../audio/audio';
import { t } from '../i18n/fr';
import type { Renderer } from '../render/renderer';
import type { GameEvent, GameState, ItemId } from '../sim/types';
import type { Hud } from '../ui/hud';
import type { Menus } from '../ui/menus';

/** Ce dont le routeur a besoin du jeu pour réagir aux événements de la simulation. */
export interface EventHost {
  readonly audio: Audio;
  readonly renderer: Renderer;
  readonly hud: Hud;
  readonly menus: Menus;
  /** Sauvegarde à une étape clé. */
  checkpoint(): void;
  /** Un joueur humain a ouvert la carte du large. */
  openMap(): void;
  /** Victoire ou défaite : la partie se termine. */
  ended(): void;
}

export function isNight(dayTime: number): boolean {
  return dayTime > 0.78 || dayTime < 0.12;
}

/** Traduit les événements de la simulation en sons, particules, messages et écrans. */
export class EventRouter {
  private wasNight = false;

  constructor(private host: EventHost) {}

  reset(s: GameState): void {
    this.wasNight = isNight(s.dayTime);
  }

  handle(s: GameState, events: readonly GameEvent[]): void {
    const { audio, renderer, hud, menus } = this.host;
    for (const e of events) {
      audio.play(e);
      renderer.onEvent(e, s);
      switch (e.type) {
        case 'collect': {
          const at = e.pos ?? s.players[e.p]!.pos;
          let i = 0;
          for (const k of Object.keys(e.items) as ItemId[]) {
            const n = e.items[k] ?? 0;
            if (n > 0) renderer.floatText(at.x, at.y - 20 - i++ * 18, `+${n} ${t(`item.${k}`)}`);
          }
          break;
        }
        case 'toast':
          hud.toast(t(e.text), 'warn');
          break;
        case 'predatorAppear':
          hud.toast(t('toast.predator'), 'warn');
          break;
        case 'predatorFlee':
          hud.toast(t('toast.predatorFlee'), 'good');
          break;
        case 'discover':
          hud.toast(t('toast.discover', { island: t(`island.${e.island}`) }), 'good');
          break;
        case 'fragment':
          hud.toast(t('toast.fragment', { n: s.fragments.length }), 'good');
          this.host.checkpoint();
          break;
        case 'offer':
          hud.toast(t('toast.offer'), 'good');
          break;
        case 'down': {
          const name = t(`player.${e.p}`);
          hud.toast(t(e.p === 1 ? 'toast.downF' : 'toast.down', { name }), 'warn');
          break;
        }
        case 'revive':
          hud.toast(t('toast.revive', { name: t(`player.${e.p}`) }), 'good');
          break;
        case 'tileBroken':
          hud.toast(t('toast.tileBroken'), 'warn');
          break;
        case 'weather':
          if (e.kind === 'orage') hud.toast(t('toast.storm'), 'warn');
          break;
        case 'dock':
          menus.arrival(e.island);
          renderer.resetScene();
          this.host.checkpoint();
          break;
        case 'undock':
          renderer.resetScene();
          this.host.checkpoint();
          break;
        case 'openMap':
          if (!s.players[e.p]!.ai) this.host.openMap();
          break;
        case 'win':
        case 'lose':
          this.host.ended();
          break;
        default:
          break;
      }
    }
    const night = isNight(s.dayTime);
    if (night && !this.wasNight && s.mode === 'sea') hud.toast(t('toast.night'), 'warn');
    this.wasNight = night;
  }
}
