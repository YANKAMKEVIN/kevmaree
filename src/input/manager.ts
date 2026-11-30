import type { Intent } from '../sim/intent';
import { P1_KEYS, P2_KEYS, PAUSE_KEYS, soloKeys } from './bindings';
import { connectedPads, emptyPad, padActive, readPad, type PadState } from './gamepad';
import { clearRaw, emptyRaw, Keyboard, type RawState } from './keyboard';
import { EdgeTracker, mergeRaw } from './merge';
import type { TouchControls } from './touch';

export interface MouseAim {
  /** Direction de visée calculée par le jeu à partir de la position du curseur. */
  dir: { x: number; y: number } | null;
  held: boolean;
}

/** Une source est-elle sollicitée (déplacement ou bouton) ? Sert à savoir quel appareil est utilisé. */
function busy(r: RawState): boolean {
  return r.move.x !== 0 || r.move.y !== 0 || r.action || r.hook || r.consume || r.build;
}

/** Nombre maximal de manettes lues (l'API Gamepad en expose quatre). */
const MAX_PADS = 4;

/**
 * Répartit claviers, manettes, tactile et souris entre les deux joueurs.
 * Tous les états intermédiaires sont préalloués : la lecture des entrées n'alloue rien à chaque image
 * (hors tableau rendu par le navigateur pour `navigator.getGamepads()`).
 */
export class InputManager {
  readonly kb = new Keyboard();
  private edges = [new EdgeTracker(), new EdgeTracker()];
  private pausePrev = false;
  touch: TouchControls | null = null;
  mouse: MouseAim = { dir: null, held: false };
  coop = false;
  lastDevice: 'keyboard' | 'pad' | 'touch' = 'keyboard';

  private readonly pads: Gamepad[] = [];
  private readonly kbRaw = emptyRaw();
  private readonly touchRaw = emptyRaw();
  private readonly mouseRaw = emptyRaw();
  private readonly padRaw: PadState[] = Array.from({ length: MAX_PADS }, emptyPad);
  private readonly padAim = Array.from({ length: MAX_PADS }, () => ({ x: 0, y: 0 }));
  private readonly list: RawState[] = [];
  private readonly merged: [RawState, RawState] = [emptyRaw(), emptyRaw()];
  private readonly mergedAim = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ];
  private readonly out: [Intent, Intent] = [null as unknown as Intent, null as unknown as Intent];

  private pad(i: number): PadState {
    return readPad(this.pads[i]!, this.padRaw[i]!, this.padAim[i]!);
  }

  raw(player: 0 | 1): RawState {
    const pads = connectedPads(this.pads);
    const list = this.list;
    list.length = 0;
    const n = Math.min(pads.length, MAX_PADS);
    if (!this.coop) {
      if (player === 1) return clearRaw(this.merged[1]);
      if (busy(this.kb.read(soloKeys(), this.kbRaw))) this.lastDevice = 'keyboard';
      list.push(this.kbRaw);
      for (let i = 0; i < n; i++) list.push(this.pad(i));
      if (this.touch?.active && busy(this.touch.read(this.touchRaw))) this.lastDevice = 'touch';
      if (this.touch?.active) list.push(this.touchRaw);
      if (this.mouse.held || this.mouse.dir) {
        const m = clearRaw(this.mouseRaw);
        m.aim = this.mouse.held ? this.mouse.dir : null;
        m.hook = this.mouse.held;
        list.push(m);
      }
    } else {
      if (busy(this.kb.read(player === 0 ? P1_KEYS : P2_KEYS, this.kbRaw))) this.lastDevice = 'keyboard';
      list.push(this.kbRaw);
      if (n >= 2) list.push(this.pad(player));
      else if (n === 1 && player === 1) list.push(this.pad(0));
      if (player === 0 && this.touch?.active) {
        if (busy(this.touch.read(this.touchRaw))) this.lastDevice = 'touch';
        list.push(this.touchRaw);
      }
    }
    const m = mergeRaw(list, this.merged[player], list.length, this.mergedAim[player]);
    for (let i = 0; i < n; i++) {
      if (padActive(pads[i]!)) {
        this.lastDevice = 'pad';
        break;
      }
    }
    return m;
  }

  /**
   * Intentions des deux joueurs pour cette image. Le tableau et les intentions sont réutilisés :
   * ils ne sont valables que jusqu'au prochain appel.
   */
  intents(): [Intent, Intent] {
    this.out[0] = this.edges[0]!.toIntent(this.raw(0));
    this.out[1] = this.edges[1]!.toIntent(this.raw(1));
    return this.out;
  }

  pausePressed(): boolean {
    let now = this.kb.any(PAUSE_KEYS);
    if (!now) {
      const pads = connectedPads(this.pads);
      for (let i = 0; i < pads.length && i < MAX_PADS; i++) {
        if (this.pad(i).pause) {
          now = true;
          break;
        }
      }
    }
    const edge = now && !this.pausePrev;
    this.pausePrev = now;
    return edge;
  }

  endFrame(): void {
    this.kb.endFrame();
    this.touch?.endFrame();
  }

  reset(): void {
    this.edges.forEach((e) => e.reset());
  }

  /**
   * Au sortir d'un menu : ce qui est encore enfoncé (Entrée qui vient de valider « Reprendre »,
   * Échap ou Start qui vient de fermer la pause) ne compte pas comme un nouvel appui en jeu.
   */
  absorbHeld(): void {
    this.reset();
    this.intents();
    // Mémorise l'état actuel des touches pause : celle qui est enfoncée ne compte pas, une autre comptera.
    this.pausePressed();
  }
}
