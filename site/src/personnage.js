// Le personnage de l'artiste : quelle pose se tient dans quelle pièce (spec personnage, §3.2).
// Module pur, sans Three.js, testé avec Vitest. Les poses sont numérotées de 1 à 9 comme les images
// de public/decor/personnage (poseN.webp pour la silhouette, visageN.webp pour le médaillon).

/** Hall : l'accueil, les deux mains ouvertes. */
export const POSE_HALL = 4;

/** Salles d'exposition : les poses avec pinceaux, palette ou peinture, de la plus parlante à la moins parlante. */
export const POSES_SALLES = Object.freeze([8, 9, 7, 2, 3, 6]);

/** Pose de la salle de rang donné (0 = première par ordre alphabétique) ; on recommence la liste au-delà de six. */
export function poseSalle(rang) {
  const n = POSES_SALLES.length;
  return POSES_SALLES[((Math.trunc(rang) % n) + n) % n];
}

const sansAccents = (texte) => texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Rang d'une salle par ordre alphabétique de son nom : stable tant que les noms ne changent pas. */
export function rangAlphabetique(salles, index) {
  const noms = salles.map((s) => sansAccents(s.nom));
  const trie = [...noms].sort((a, b) => a.localeCompare(b, 'fr'));
  const rang = trie.indexOf(noms[index]);
  return rang < 0 ? 0 : rang;
}

/** Pose à utiliser dans une pièce : -1 = hall, sinon index de la salle dans la liste. */
export function poseDeLaPiece(index, salles) {
  return index < 0 ? POSE_HALL : poseSalle(rangAlphabetique(salles, index));
}

export const urlSilhouette = (pose) => `/decor/personnage/pose${pose}.webp`;
export const urlVisage = (pose) => `/decor/personnage/visage${pose}.webp`;
