import { guideLearned, guideStep, HAND_PATH, type GuideTarget } from '../app/guide';
import { t } from '../i18n/fr';
import { keyLabel, soloKeys } from '../input/bindings';
import type { KVStore } from '../save/save';
import { saveProfile, type Profile } from '../save/profile';
import type { GameState } from '../sim/types';
import { el } from './dom';

/**
 * Main fantôme du premier geste : elle tapote le bouton Grappin, éclairé, pendant que le reste de
 * l'écran s'assombrit. Rien ici ne prend les touchers (`pointer-events: none`) : on touche le
 * bouton « à travers » la main. Au premier lancer, le profil le retient et la main ne revient plus.
 * Au clavier, une bulle donne la touche à la place de la main.
 */
export class GuideOverlay {
  readonly root = el('div', 'guide');
  private readonly spot = el('div', 'guide-spot');
  private readonly hand: SVGSVGElement;
  private readonly tip = el('p', 'guide-tip');
  private shown: GuideTarget | null = null;
  private touch = false;

  constructor(
    parent: HTMLElement,
    private readonly profile: Profile,
    private readonly store: KVStore,
  ) {
    this.root.hidden = true;
    this.root.setAttribute('aria-live', 'polite');
    this.root.innerHTML = `<svg class="guide-hand" viewBox="0 0 64 64" aria-hidden="true"><path class="ombre" d="${HAND_PATH}" transform="translate(0 4)"/><path d="${HAND_PATH}"/></svg>`;
    this.hand = this.root.querySelector('svg')!;
    this.root.prepend(this.spot);
    this.root.appendChild(this.tip);
    parent.appendChild(this.root);
  }

  get visible(): boolean {
    return this.shown !== null;
  }

  /** À chaque image de jeu : ne touche au DOM que si la cible change. */
  frame(s: GameState | null, playing: boolean, touch: boolean): void {
    if (!this.profile.guideDone && guideLearned(s)) {
      this.profile.guideDone = true;
      saveProfile(this.store, this.profile);
    }
    const step = playing ? guideStep(s, this.profile.guideDone) : null;
    if (step === this.shown && touch === this.touch) return;
    this.shown = step;
    this.touch = touch;
    this.root.hidden = step === null;
    if (step) this.place();
  }

  /** Recalé sur le bouton (au changement de cible et au redimensionnement). */
  place(): void {
    if (!this.shown) return;
    const btn = this.touch ? this.root.parentElement?.querySelector<HTMLElement>('.touch.visible .tb-hook') : null;
    const r = btn?.getBoundingClientRect();
    const onButton = !!r && r.width > 0;
    this.root.classList.toggle('on-button', onButton);
    this.hand.style.display = onButton ? '' : 'none';
    this.spot.style.display = onButton ? '' : 'none';
    if (onButton) {
      const pad = 14;
      const size = Math.max(r.width, r.height) + pad * 2;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      this.spot.style.cssText = `left:${cx - size / 2}px;top:${cy - size / 2}px;width:${size}px;height:${size}px`;
      // Le bout du doigt (29, 7 dans une boîte de 64) se pose un peu sous le centre du bouton.
      this.hand.style.left = `${cx - 29 * 1.1}px`;
      this.hand.style.top = `${cy + r.height * 0.12 - 7 * 1.1}px`;
      this.tip.textContent = t('guide.hook.touch');
      this.tip.style.bottom = `${innerHeight - r.top + 64}px`;
    } else {
      this.tip.textContent = t('guide.hook.keys', { key: keyLabel(soloKeys().hook[0]!) });
      this.tip.style.bottom = '';
    }
  }
}
