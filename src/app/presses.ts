import { idleIntent, type Intent } from '../sim/intent';

type Press = { action: boolean; hook: boolean; consume: boolean; build: boolean };

/**
 * Garde les appuis d'une image où aucun pas de simulation n'a été joué.
 * Sur un écran 120 Hz, une image sur deux ne fait avancer la simulation (60 Hz) d'aucun pas :
 * sans ce tampon, un appui sur deux tombait dans le vide. Le grappin aussi : un tapotement bref
 * sur « Grappin » doit charger au moins un pas, sinon le premier geste guidé pouvait se perdre.
 */
export class PressBuffer {
  private readonly kept: [Press, Press] = [
    { action: false, hook: false, consume: false, build: false },
    { action: false, hook: false, consume: false, build: false },
  ];

  /** Ajoute aux intentions de l'image les appuis gardés depuis l'image précédente. */
  apply(intents: [Intent, Intent]): void {
    for (let i = 0; i < 2; i++) {
      const k = this.kept[i]!;
      const it = intents[i]!;
      it.action ||= k.action;
      it.hook ||= k.hook;
      it.consume ||= k.consume;
      it.build ||= k.build;
    }
  }

  /** Après l'image : si aucun pas n'a été joué, on garde les appuis pour la suivante. */
  settle(intents: [Intent, Intent], stepped: boolean): void {
    for (let i = 0; i < 2; i++) {
      const k = this.kept[i]!;
      const it = intents[i]!;
      k.action = !stepped && it.action;
      k.hook = !stepped && it.hook;
      k.consume = !stepped && it.consume;
      k.build = !stepped && it.build;
    }
  }

  clear(): void {
    this.settle([idleIntent(), idleIntent()], true);
  }
}
