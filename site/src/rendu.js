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
