/**
 * Pièces de l'habillage « Bois flotté et cordages » : le balisage des objets qui ne sont pas de
 * simples boîtes (l'enseigne pendue de l'accueil) et la géométrie des jauges en corde.
 * Les matières (planche, corde, toile) sont dans les feuilles CSS voisines.
 */

/** Côté où la corde d'une jauge est nouée : elle se raccourcit vers lui. */
export type Amarrage = 'gauche' | 'droite';

/** Nombre de planches de l'enseigne (le CSS les décale une à une). */
export const PLANCHES_ENSEIGNE = 3;

/**
 * Enseigne de l'accueil : planches goudronnées pendues à deux amarres, titre peint dessus, devise
 * sur une planchette pendue dessous. `titre` est du HTML sûr (texte fixe du jeu), `devise` aussi.
 */
export function enseigne(titre: string, devise: string): string {
  const planches = '<i class="pl" aria-hidden="true"></i>'.repeat(PLANCHES_ENSEIGNE);
  return `<div class="enseigne">
    <i class="amarre g" aria-hidden="true"></i><i class="amarre d" aria-hidden="true"></i>
    <div class="enseigne-bois">${planches}<h1 class="logo">${titre}</h1></div>
    <p class="tagline">${devise}</p>
  </div>`;
}

/** Le titre peint : « Kev » en orange gilet, « marée » en toile. */
export const TITRE_PEINT = '<span class="logo-k">Kev</span><span class="logo-m">marée</span>';

/**
 * Transformation d'une jauge en corde. La corde garde sa longueur et glisse hors de son logement
 * (pas de mise à l'échelle : les torons ne s'écrasent pas, et le bout effiloché suit).
 * `demis` : valeur en demi-pourcents, de 0 (vide) à 200 (pleine).
 */
export function cordeTransform(demis: number, amarrage: Amarrage): string {
  const manque = 100 - Math.min(200, Math.max(0, demis)) / 2;
  return `translateX(${amarrage === 'gauche' ? -manque : manque}%)`;
}
