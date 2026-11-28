/**
 * Régulateur de qualité : mesure les images par seconde et demande de passer en qualité basse
 * après plusieurs secondes lentes d'affilée. Pur et testable.
 */
export class QualityGovernor {
  private t = 0;
  private frames = 0;
  private slow = 0;
  fps = 60;

  constructor(
    readonly threshold = 42,
    readonly slowSecondsToDrop = 3,
  ) {}

  /** À appeler à chaque image. Renvoie true quand il faut baisser la qualité. */
  sample(dt: number, active: boolean): boolean {
    this.t += dt;
    this.frames++;
    if (this.t < 1) return false;
    this.fps = this.frames / this.t;
    this.t = 0;
    this.frames = 0;
    if (!active) return false;
    if (this.fps < this.threshold) this.slow++;
    else this.slow = Math.max(0, this.slow - 1);
    if (this.slow >= this.slowSecondsToDrop) {
      this.slow = 0;
      return true;
    }
    return false;
  }
}
