import { connectedPads, emptyPad, readPad } from '../input/gamepad';

/** Navigation clavier / manette dans un panneau de menu (focus sur les éléments [data-nav]). */
export class MenuNav {
  private panel: HTMLElement | null = null;
  private prev = { up: false, down: false, left: false, right: false, ok: false, back: false };
  private now = { up: false, down: false, left: false, right: false, ok: false, back: false };
  private readonly pads: Gamepad[] = [];
  private readonly padState = emptyPad();
  onBack: (() => void) | null = null;
  onMove: (() => void) | null = null;

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (!this.panel) return;
      const c = e.code;
      if (['ArrowDown', 'KeyS'].includes(c)) this.move(1, e);
      else if (['ArrowUp', 'KeyW'].includes(c)) this.move(-1, e);
      else if (['ArrowLeft', 'KeyA'].includes(c)) this.side(-1, e);
      else if (['ArrowRight', 'KeyD'].includes(c)) this.side(1, e);
      else if (c === 'Escape' && this.onBack) {
        e.preventDefault();
        e.stopPropagation();
        this.onBack();
      }
    });
  }

  attach(panel: HTMLElement | null, onBack: (() => void) | null = null): void {
    this.panel = panel;
    this.onBack = onBack;
    if (panel) requestAnimationFrame(() => this.items()[0]?.focus({ preventScroll: true }));
  }

  get active(): boolean {
    return !!this.panel;
  }

  private items(): HTMLElement[] {
    if (!this.panel) return [];
    return Array.from(this.panel.querySelectorAll<HTMLElement>('[data-nav]')).filter((x) => !x.hasAttribute('disabled') && x.offsetParent !== null);
  }

  private move(d: number, e?: Event): void {
    const items = this.items();
    if (!items.length) return;
    e?.preventDefault();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const n = items[(i + d + items.length) % items.length]!;
    n.focus({ preventScroll: false });
    this.onMove?.();
  }

  private side(d: number, e?: Event): void {
    const a = document.activeElement as HTMLElement | null;
    if (a && a.tagName === 'INPUT' && (a as HTMLInputElement).type === 'range') {
      if (!e) {
        const r = a as HTMLInputElement;
        r.value = String(Number(r.value) + d * Number(r.step || 0.1));
        r.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return;
    }
    if (a?.dataset.side) {
      e?.preventDefault();
      a.dispatchEvent(new CustomEvent('side', { detail: d }));
      return;
    }
    this.move(d, e);
  }

  /** À appeler à chaque image pour la manette. */
  poll(): void {
    if (!this.panel) return;
    const pad = connectedPads(this.pads)[0];
    if (!pad) return;
    const r = readPad(pad, this.padState);
    const now = this.now;
    now.up = r.move.y < -0.6;
    now.down = r.move.y > 0.6;
    now.left = r.move.x < -0.6;
    now.right = r.move.x > 0.6;
    now.ok = r.action;
    now.back = r.build || r.pause;
    const prev = this.prev;
    if (now.down && !prev.down) this.move(1);
    if (now.up && !prev.up) this.move(-1);
    if (now.left && !prev.left) this.side(-1);
    if (now.right && !prev.right) this.side(1);
    if (now.ok && !prev.ok) (document.activeElement as HTMLElement | null)?.click();
    if (now.back && !prev.back) this.onBack?.();
    // Échange des deux objets : l'état courant devient le précédent sans allocation.
    this.prev = now;
    this.now = prev;
  }
}
