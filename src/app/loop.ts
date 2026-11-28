/**
 * Accumulateur de pas fixe, sans DOM ni horloge : la boucle d'affichage lui donne le temps écoulé,
 * il dit combien de pas de simulation jouer. Testable à l'unité.
 */
export class FixedStepper {
  acc = 0;

  constructor(
    readonly step: number,
    /** Nombre maximal de pas par image à vitesse 1 (évite la « spirale de la mort » après un gel). */
    readonly maxStepsPerFrame = 12,
  ) {}

  /**
   * Avance de `dt` secondes réelles à la vitesse `speed` et appelle `tick(premier)` pour chaque pas.
   * `tick` renvoie false pour interrompre (pause, fin de partie…). Renvoie le nombre de pas joués.
   */
  advance(dt: number, speed: number, tick: (first: boolean) => boolean): number {
    this.acc += dt * speed;
    const cap = this.maxStepsPerFrame * Math.max(1, speed);
    let steps = 0;
    while (this.acc >= this.step && steps < cap) {
      this.acc -= this.step;
      const go = tick(steps === 0);
      steps++;
      if (!go) break;
    }
    // Trop de retard (onglet gelé, débogueur) : on abandonne la dette plutôt que d'accélérer.
    if (this.acc > 1) this.acc = 0;
    return steps;
  }

  reset(): void {
    this.acc = 0;
  }
}

/** Temps écoulé entre deux images, plafonné : un retour d'onglet caché ne fait pas de saut. */
export function frameDelta(now: number, last: number, max = 0.1): number {
  return Math.min(max, Math.max(0, (now - last) / 1000));
}
