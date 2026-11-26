import type { KeySet } from './bindings';

export interface RawState {
  move: { x: number; y: number };
  aim: { x: number; y: number } | null;
  action: boolean;
  hook: boolean;
  consume: boolean;
  build: boolean;
}

export const emptyRaw = (): RawState => ({ move: { x: 0, y: 0 }, aim: null, action: false, hook: false, consume: false, build: false });

export class Keyboard {
  readonly down = new Set<string>();
  /** Touches enfoncées depuis la dernière frame : un appui très bref n'est jamais perdu. */
  private tapped = new Set<string>();
  private listeners: ((code: string) => void)[] = [];

  attach(target: Window): () => void {
    const kd = (e: KeyboardEvent) => {
      if (e.repeat) return;
      this.down.add(e.code);
      this.tapped.add(e.code);
      for (const l of this.listeners) l(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash'].includes(e.code)) e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => this.down.delete(e.code);
    const blur = () => {
      this.down.clear();
      this.tapped.clear();
    };
    target.addEventListener('keydown', kd);
    target.addEventListener('keyup', ku);
    target.addEventListener('blur', blur);
    return () => {
      target.removeEventListener('keydown', kd);
      target.removeEventListener('keyup', ku);
      target.removeEventListener('blur', blur);
    };
  }

  onPress(fn: (code: string) => void): void {
    this.listeners.push(fn);
  }

  any(codes: string[]): boolean {
    return codes.some((c) => this.down.has(c) || this.tapped.has(c));
  }

  /** À appeler une fois par frame, après lecture des entrées. */
  endFrame(): void {
    this.tapped.clear();
  }

  read(keys: KeySet): RawState {
    const x = (this.any(keys.right) ? 1 : 0) - (this.any(keys.left) ? 1 : 0);
    const y = (this.any(keys.down) ? 1 : 0) - (this.any(keys.up) ? 1 : 0);
    const l = Math.hypot(x, y) || 1;
    return {
      move: { x: x / l, y: y / l },
      aim: null,
      action: this.any(keys.action),
      hook: this.any(keys.hook),
      consume: this.any(keys.consume),
      build: this.any(keys.build),
    };
  }
}
