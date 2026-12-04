// Réglages de rendu purs (sans Three.js), testés avec Vitest.

/** Couleurs de la marque, en nombres pour Three.js. */
export const COULEURS = Object.freeze({
  anthracite: 0x2b2d31,
  creme: 0xf4f1ec,
  grisClair: 0xd9dbde,
  bordeaux: 0x6d1a2b,
});

/** Hauteur des yeux du visiteur, en mètres. */
export const HAUTEUR_YEUX = 1.6;

/** Résolution de rendu limitée à 2× l'écran (spec §7). */
export function ratioPixels(ratioEcran) {
  const ratio = Number(ratioEcran);
  if (!Number.isFinite(ratio) || ratio <= 0) return 1;
  return Math.min(ratio, 2);
}

/** Téléphone ou tablette : écran tactile sans souris. */
export function estMobile() {
  return typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);
}

/**
 * Réglages de rendu selon l'appareil (spec §7, ticket 10).
 * Téléphone : images « moyen », pas d'ombres en temps réel, anticrénelage seulement sur les écrans peu denses,
 * filtrage anisotrope réduit ; résolution limitée à 2× l'écran partout.
 */
export function reglagesRendu(mobile, ratioEcran) {
  const ratio = ratioPixels(ratioEcran);
  return {
    taille: mobile ? 'moyen' : 'grand',
    ombres: false,
    antialias: !mobile || ratio < 2,
    anisotropieMax: mobile ? 2 : 8,
    ratioMax: ratio,
    // Images par seconde visées : 30 au minimum sur téléphone, 60 sur ordinateur (on tolère 45 avant de baisser).
    fpsCible: mobile ? 30 : 45,
  };
}

/** Paliers de résolution essayés quand l'appareil peine. */
export const PALIERS_RATIO = [2, 1.5, 1.25, 1];

/**
 * Baisse la résolution de rendu d'un palier quand la cadence reste sous la cible pendant qu'on bouge.
 * Ne remonte jamais, pour éviter un clignotement de qualité.
 */
export class AjusteurRatio {
  /**
   * @param {number} ratioMax ratio de départ (déjà limité à 2)
   * @param {object} [options]
   * @param {number} [options.fpsCible]
   * @param {number} [options.fenetre] durée de mesure en secondes
   */
  constructor(ratioMax, { fpsCible = 30, fenetre = 2 } = {}) {
    this.paliers = [ratioMax, ...PALIERS_RATIO.filter((p) => p < ratioMax)];
    this.niveau = 0;
    this.fpsCible = fpsCible;
    this.fenetre = fenetre;
    this.temps = 0;
    this.images = 0;
  }

  get ratio() {
    return this.paliers[this.niveau];
  }

  /**
   * À appeler avec l'écart (s) entre deux images dessinées à la suite, pendant un mouvement.
   * @returns {number|null} le nouveau ratio s'il change, sinon null
   */
  mesurer(dt) {
    if (!(dt > 0) || dt > 0.25) return null; // pause, onglet caché : on ne compte pas
    this.temps += dt;
    this.images += 1;
    if (this.temps < this.fenetre) return null;
    const fps = this.images / this.temps;
    this.temps = 0;
    this.images = 0;
    if (fps < this.fpsCible * 0.9 && this.niveau < this.paliers.length - 1) {
      this.niveau += 1;
      return this.ratio;
    }
    return null;
  }
}
