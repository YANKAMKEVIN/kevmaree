import type { Intent } from '../sim/intent';
import { P1_KEYS, P2_KEYS, PAUSE_KEYS, soloKeys } from './bindings';
import { connectedPads, readPad } from './gamepad';
import { Keyboard, type RawState } from './keyboard';
import { EdgeTracker, mergeRaw } from './merge';
import type { TouchControls } from './touch';

export interface MouseAim {
  /** Direction de visée calculée par le jeu à partir de la position du curseur. */
  dir: { x: number; y: number } | null;
  held: boolean;
}

/** Répartit claviers, manettes, tactile et souris entre les deux joueurs. */
export class InputManager {
  readonly kb = new Keyboard();
  private edges = [new EdgeTracker(), new EdgeTracker()];
  private pausePrev = false;
  touch: TouchControls | null = null;
  mouse: MouseAim = { dir: null, held: false };
  coop = false;
  lastDevice: 'keyboard' | 'pad' | 'touch' = 'keyboard';

  raw(player: 0 | 1): RawState {
    const pads = connectedPads();
    const list: RawState[] = [];
    if (!this.coop) {
      if (player === 1) return mergeRaw([]);
      list.push(this.kb.read(soloKeys()));
      for (const p of pads) list.push(readPad(p));
      if (this.touch?.active) list.push(this.touch.read());
      if (this.mouse.held || this.mouse.dir) list.push({ move: { x: 0, y: 0 }, aim: this.mouse.held ? this.mouse.dir : null, action: false, hook: this.mouse.held, consume: false, build: false });
    } else {
      list.push(this.kb.read(player === 0 ? P1_KEYS : P2_KEYS));
      if (pads.length >= 2) {
        const p = pads[player];
        if (p) list.push(readPad(p));
      } else if (pads.length === 1 && player === 1) list.push(readPad(pads[0]!));
      if (player === 0 && this.touch?.active) list.push(this.touch.read());
    }
    const m = mergeRaw(list);
    if (pads.some((p) => p.buttons.some((b) => b.pressed) || p.axes.some((a) => Math.abs(a) > 0.5))) this.lastDevice = 'pad';
    return m;
  }

  intents(): [Intent, Intent] {
    return [this.edges[0]!.toIntent(this.raw(0)), this.edges[1]!.toIntent(this.raw(1))];
  }

  pausePressed(): boolean {
    const now = this.kb.any(PAUSE_KEYS) || connectedPads().some((p) => readPad(p).pause);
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
}
