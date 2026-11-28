import { t } from '../i18n/fr';
import { emptyRaw, type RawState } from './keyboard';

/** Commandes tactiles : joystick virtuel à gauche, boutons à droite. */
export class TouchControls {
  readonly root: HTMLElement;
  private stickId: number | null = null;
  private readonly origin = { x: 0, y: 0 };
  private readonly vec = { x: 0, y: 0 };
  private held = { action: false, hook: false, consume: false, build: false };
  /** Appuis vus depuis la dernière image : un tapotement plus court qu'une image n'est pas perdu. */
  private tapped = { action: false, hook: false, consume: false, build: false };
  private knob: HTMLElement;
  private base: HTMLElement;
  active = false;

  constructor(parent: HTMLElement, private onPause: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'touch';
    this.root.innerHTML = `
      <div class="touch-stick-zone"><div class="touch-base"><div class="touch-knob"></div></div></div>
      <div class="touch-buttons">
        <button class="tb tb-hook" data-k="hook"><span>${t('touch.hook')}</span></button>
        <button class="tb tb-action" data-k="action"><span>${t('touch.action')}</span></button>
        <button class="tb tb-eat" data-k="consume"><span>${t('touch.eat')}</span></button>
        <button class="tb tb-build" data-k="build"><span>${t('touch.build')}</span></button>
      </div>
      <button class="tb-pause" aria-label="Pause">❚❚</button>`;
    parent.appendChild(this.root);
    this.knob = this.root.querySelector('.touch-knob')!;
    this.base = this.root.querySelector('.touch-base')!;
    const zone = this.root.querySelector<HTMLElement>('.touch-stick-zone')!;
    zone.addEventListener('pointerdown', (e) => this.stickStart(e));
    window.addEventListener('pointermove', (e) => this.stickMove(e), { passive: true });
    window.addEventListener('pointerup', (e) => this.stickEnd(e));
    window.addEventListener('pointercancel', (e) => this.stickEnd(e));
    for (const btn of this.root.querySelectorAll<HTMLButtonElement>('.tb')) {
      const k = btn.dataset.k as keyof typeof this.held;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        this.held[k] = true;
        this.tapped[k] = true;
        btn.classList.add('on');
        navigator.vibrate?.(8);
      });
      const up = () => {
        this.held[k] = false;
        btn.classList.remove('on');
      };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
    }
    this.root.querySelector('.tb-pause')!.addEventListener('click', () => this.onPause());
    window.addEventListener('touchstart', () => this.show(), { once: true, passive: true });
    if (window.matchMedia?.('(pointer: coarse)').matches) this.show();
  }

  show(): void {
    this.active = true;
    this.root.classList.add('visible');
  }

  setVisible(v: boolean): void {
    this.root.style.display = v ? '' : 'none';
  }

  private stickStart(e: PointerEvent): void {
    if (this.stickId !== null) return;
    this.stickId = e.pointerId;
    this.origin.x = e.clientX;
    this.origin.y = e.clientY;
    this.base.style.left = `${e.clientX}px`;
    this.base.style.top = `${e.clientY}px`;
    this.base.classList.add('on');
    this.vec.x = 0;
    this.vec.y = 0;
  }

  private stickMove(e: PointerEvent): void {
    if (e.pointerId !== this.stickId) return;
    const dx = e.clientX - this.origin.x;
    const dy = e.clientY - this.origin.y;
    const max = 52;
    const l = Math.hypot(dx, dy);
    const k = l > max ? max / l : 1;
    this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    this.vec.x = (dx * k) / max;
    this.vec.y = (dy * k) / max;
  }

  private stickEnd(e: PointerEvent): void {
    if (e.pointerId !== this.stickId) return;
    this.stickId = null;
    this.vec.x = 0;
    this.vec.y = 0;
    this.knob.style.transform = '';
    this.base.classList.remove('on');
  }

  /** Lit les commandes tactiles dans `out` (réutilisé d'une image à l'autre). */
  read(r: RawState = emptyRaw()): RawState {
    r.move.x = this.vec.x;
    r.move.y = this.vec.y;
    r.aim = null;
    r.action = this.held.action || this.tapped.action;
    r.hook = this.held.hook || this.tapped.hook;
    r.consume = this.held.consume || this.tapped.consume;
    r.build = this.held.build || this.tapped.build;
    return r;
  }

  /** Fin d'image : on oublie les tapotements déjà lus. */
  endFrame(): void {
    const t = this.tapped;
    t.action = t.hook = t.consume = t.build = false;
  }
}
