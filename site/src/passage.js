// Passage fluide entre le hall et les salles (ticket 106) : module pur, sans DOM ni Three.js, testé avec Vitest.
//
// Tout se passe dans le repère du hall. Chaque salle est placée derrière son arche : son mur sud (sa porte)
// fait face à l'arche, séparé d'elle par un court sas qui passe de la largeur de l'arche (2,2 m) à celle
// de la porte (1,4 m). Le visiteur marche d'une pièce à l'autre sans changer de repère.
//
// Repère du sas d'une arche : d = profondeur depuis le plan intérieur du mur du hall (> 0 vers la salle),
// t = position latérale depuis le centre de l'arche.
import { limiter, RAYON } from './deplacement.js';

export const SAS = Object.freeze({
  longueur: 1, // couloir entre le mur du hall et le mur de la salle
  epaisseurMur: 0.2, // même épaisseur que dans salle3d.js
});

/** Distance entre le plan intérieur du mur du hall et le plan intérieur du mur sud de la salle. */
export const PROFONDEUR_SAS = SAS.epaisseurMur * 2 + SAS.longueur;

/**
 * On prépare la salle voisine sous ce seuil (m), et on la libère au-delà du seuil de libération.
 * 4,5 m plutôt que 3 m : la salle a le temps de se préparer, images comprises, avant qu'on arrive sous l'arche,
 * et le centre du hall (à plus de 5 m de toute arche) reste sans aucune image d'oeuvre.
 */
export const SEUIL_CHARGEMENT = 4.5;
export const SEUIL_LIBERATION = 5;

/** Marge autour du milieu du sas avant de changer de pièce, pour ne pas basculer à chaque pas. */
const HYSTERESIS = 0.1;

/** Lacet (rotation Y) tourné vers l'extérieur du hall, à travers une arche du mur donné. */
const ORIENTATION = Object.freeze({
  nord: 0, ouest: Math.PI / 2, est: -Math.PI / 2, sud: Math.PI,
});

/** Centre d'une arche, sur le plan intérieur du mur du hall. */
function centreArche(porte, hall) {
  const L = hall.largeur / 2;
  const P = hall.profondeur / 2;
  return {
    nord: { x: porte.centre, z: -P },
    sud: { x: porte.centre, z: P },
    est: { x: L, z: porte.centre },
    ouest: { x: -L, z: porte.centre },
  }[porte.mur];
}

/**
 * Place une salle derrière son arche du hall.
 * @param {{mur:string, centre:number, largeur:number}} porteHall arche du hall
 * @param {{largeur:number, profondeur:number}} hall agencement du hall
 * @param {{profondeur:number}} salle agencement de la salle
 * @returns {{x:number, z:number, angle:number, arche:{x:number,z:number}, porteHall:object, demiProfondeur:number}}
 *   x, z : centre de la salle dans le repère du hall ; angle : rotation Y de la salle.
 */
export function poseSalle(porteHall, hall, salle) {
  const angle = ORIENTATION[porteHall.mur] ?? 0;
  const arche = centreArche(porteHall, hall);
  const u = { x: -Math.sin(angle), z: -Math.cos(angle) }; // vers l'extérieur du hall
  const distance = PROFONDEUR_SAS + salle.profondeur / 2;
  return {
    x: arche.x + u.x * distance,
    z: arche.z + u.z * distance,
    angle,
    arche,
    porteHall,
    demiProfondeur: salle.profondeur / 2,
  };
}

/** Point du repère de la salle vers le repère du hall (même rotation que Object3D.rotation.y). */
export function versHall(pose, p) {
  const c = Math.cos(pose.angle);
  const s = Math.sin(pose.angle);
  return { x: pose.x + p.x * c + p.z * s, z: pose.z - p.x * s + p.z * c };
}

/** Point du repère du hall vers le repère de la salle. */
export function versSalle(pose, p) {
  const c = Math.cos(pose.angle);
  const s = Math.sin(pose.angle);
  const dx = p.x - pose.x;
  const dz = p.z - pose.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** Regard (lacet) du repère de la salle vers celui du hall. */
export function lacetVersHall(pose, lacet) {
  return lacet + pose.angle;
}

/** Point du repère du hall vers le repère du sas : { t, d }. */
export function versSas(pose, p) {
  const c = Math.cos(pose.angle);
  const s = Math.sin(pose.angle);
  const dx = p.x - pose.arche.x;
  const dz = p.z - pose.arche.z;
  return { t: dx * c - dz * s, d: -dx * s - dz * c };
}

/** Point du repère du sas vers le repère du hall. */
export function depuisSas(pose, { t, d }) {
  const c = Math.cos(pose.angle);
  const s = Math.sin(pose.angle);
  return { x: pose.arche.x + t * c - d * s, z: pose.arche.z - t * s - d * c };
}

/**
 * Demi-largeur libre du passage à la profondeur d : arche du hall, puis sas qui se resserre, puis porte de la salle.
 * @param {number} d
 * @param {number} demiArche demi-largeur de l'arche du hall
 * @param {number} demiPorte demi-largeur de la porte de la salle
 */
export function demiLargeurPassage(d, demiArche, demiPorte) {
  const debut = SAS.epaisseurMur;
  const fin = SAS.epaisseurMur + SAS.longueur;
  if (d <= debut) return demiArche;
  if (d >= fin) return demiPorte;
  return demiArche + ((d - debut) / (fin - debut)) * (demiPorte - demiArche);
}

/**
 * Collisions de la visite, dans le repère du hall.
 * @param {{x:number, z:number}} p position voulue
 * @param {object} contexte
 * @param {'hall'|'salle'} contexte.ici pièce courante
 * @param {object|null} contexte.hall { limites } si le hall est construit
 * @param {object|null} contexte.salle { limites, pose, porte } si une salle est construite
 * @returns {{x:number, z:number}}
 */
export function limiterVisite(p, { ici, hall, salle }, rayon = RAYON) {
  const dansSalle = (q) => versHall(salle.pose, limiter(versSalle(salle.pose, q), salle.limites, [], rayon));
  const dansHall = (q) => {
    const r = limiter(q, hall.limites, [], rayon);
    return { x: r.x, z: r.z };
  };
  // Une seule pièce construite : ses portes restent fermées (on ne passe que vers une pièce présente).
  if (!hall || !salle) {
    if (ici === 'salle' && salle) return dansSalle(p);
    if (hall) return dansHall(p);
    return { x: p.x, z: p.z };
  }

  const { pose } = salle;
  const demiArche = pose.porteHall.largeur / 2;
  const demiPorte = salle.porte.largeur / 2;
  const montant = rayon * 0.6; // marge contre les montants, comme dans limiter()
  const { t, d } = versSas(pose, p);
  // Entre les deux murs, le sas est fermé : on y reste. Dans l'épaisseur d'un mur, seule l'ouverture laisse passer.
  const debutSas = SAS.epaisseurMur;
  const finSas = SAS.epaisseurMur + SAS.longueur;
  let dansPassage;
  if (d >= debutSas && d <= finSas) dansPassage = true;
  else if (d < debutSas) dansPassage = d > -rayon && Math.abs(t) <= demiArche;
  else dansPassage = d < PROFONDEUR_SAS + rayon && Math.abs(t) <= demiPorte;
  if (!dansPassage) return d < debutSas ? dansHall(p) : dansSalle(p);

  // Dans l'arche, le sas ou la porte : on reste entre les murs du passage.
  const libre = Math.max(0, demiLargeurPassage(d, demiArche, demiPorte) - montant);
  return depuisSas(pose, { t: Math.max(-libre, Math.min(libre, t)), d });
}

/**
 * Pièce courante selon la position : on change au milieu du sas, avec une petite marge.
 * @param {number} d profondeur dans le sas (repère du sas)
 * @param {'hall'|'salle'} actuelle
 * @returns {'hall'|'salle'}
 */
export function pieceCourante(d, actuelle) {
  const milieu = PROFONDEUR_SAS / 2;
  if (actuelle === 'hall' && d > milieu + HYSTERESIS) return 'salle';
  if (actuelle === 'salle' && d < milieu - HYSTERESIS) return 'hall';
  return actuelle;
}

/**
 * Dans le hall : la salle voisine à garder construite.
 * @param {{index:number, distance:number}[]} arches distance du visiteur à chaque arche
 * @param {number|null} actuelle salle voisine déjà construite
 * @returns {number|null}
 */
export function salleVoisine(arches, actuelle = null) {
  const courante = arches.find((a) => a.index === actuelle);
  const proche = arches.reduce((a, b) => (b.distance < (a?.distance ?? Infinity) ? b : a), null);
  if (courante && courante.distance <= SEUIL_LIBERATION) {
    // On garde la salle construite, sauf si une autre arche est nettement plus proche et sous le seuil.
    if (proche && proche.index !== actuelle && proche.distance < SEUIL_CHARGEMENT && proche.distance < courante.distance - 0.5) {
      return proche.index;
    }
    return actuelle;
  }
  return proche && proche.distance < SEUIL_CHARGEMENT ? proche.index : null;
}

/**
 * Les pièces à garder en mémoire, au plus deux : la pièce courante et sa voisine.
 * @param {number} ici -1 pour le hall, sinon index de la salle
 * @param {number|null} voisine index de la salle voisine (dans le hall), ou -1 pour le hall (dans une salle)
 */
export function piecesEnMemoire(ici, voisine) {
  const pieces = [ici];
  if (voisine !== null && voisine !== undefined && voisine !== ici) pieces.push(voisine);
  return pieces;
}

/**
 * Chemin d'un passage automatique (bouton, clic sur une porte) : devant la porte, puis à travers le sas,
 * jusqu'au point d'arrivée. Points dans le repère du hall.
 * @param {object} pose pose de la salle
 * @param {'hall'|'salle'} vers pièce d'arrivée
 * @param {{x:number,z:number}} arrivee point d'arrivée
 */
export function cheminPassage(pose, vers, arrivee) {
  const avantArche = depuisSas(pose, { t: 0, d: -0.9 });
  const apresPorte = depuisSas(pose, { t: 0, d: PROFONDEUR_SAS + 0.6 });
  return vers === 'salle' ? [avantArche, apresPorte, arrivee] : [apresPorte, avantArche, arrivee];
}

/** Longueur d'un chemin (m). */
export function longueurChemin(depart, points) {
  let total = 0;
  let precedent = depart;
  for (const p of points) {
    total += Math.hypot(p.x - precedent.x, p.z - precedent.z);
    precedent = p;
  }
  return total;
}

/** Au-delà de cette distance jusqu'à la porte, un saut lointain se fait par un bref fondu. */
export const DISTANCE_GLISSEMENT = 6;

/**
 * Comment rejoindre une autre pièce sans marcher : glissement, fondu ou placement direct.
 * @param {number} distancePorte distance du visiteur à la porte à franchir
 * @param {boolean} mouvementReduit préférence prefers-reduced-motion
 * @returns {'glisser'|'fondu'|'placer'}
 */
export function modeSaut(distancePorte, mouvementReduit) {
  if (mouvementReduit) return 'placer';
  return distancePorte < DISTANCE_GLISSEMENT ? 'glisser' : 'fondu';
}

/**
 * Emprise au sol d'une salle placée derrière son arche, murs compris, dans le repère du hall :
 * { minX, maxX, minZ, maxZ }. Les salles sont tournées d'un quart de tour au plus, l'emprise est donc exacte.
 */
export function emprise(pose, salle, epaisseur = SAS.epaisseurMur) {
  const L = salle.largeur / 2 + epaisseur;
  const P = salle.profondeur / 2 + epaisseur;
  const coins = [[-L, -P], [L, -P], [L, P], [-L, P]].map(([x, z]) => versHall(pose, { x, z }));
  return {
    minX: Math.min(...coins.map((c) => c.x)),
    maxX: Math.max(...coins.map((c) => c.x)),
    minZ: Math.min(...coins.map((c) => c.z)),
    maxZ: Math.max(...coins.map((c) => c.z)),
  };
}

/** Vrai si deux emprises se recouvrent (un simple contact ne compte pas). */
export function chevauchent(a, b, marge = 1e-6) {
  return a.minX < b.maxX - marge && b.minX < a.maxX - marge && a.minZ < b.maxZ - marge && b.minZ < a.maxZ - marge;
}

/**
 * Toutes les salles sont construites dès l'entrée (le décor factice n'est plus montré). Grandes salles en couloir :
 * deux salles peuvent se recouvrir derrière leurs arches ; on masque alors celles qui recouvrent la salle active
 * (celle où l'on est, ou dont l'arche est la plus proche), pour ne jamais montrer deux salles mêlées.
 * @param {object[]} emprises emprise de chaque salle, par index
 * @param {number|null} active index de la salle active
 * @returns {Set<number>} index des salles à masquer
 */
export function sallesMasquees(emprises, active) {
  const masquees = new Set();
  if (active === null || active === undefined || !emprises[active]) return masquees;
  emprises.forEach((e, i) => {
    if (i !== active && chevauchent(e, emprises[active])) masquees.add(i);
  });
  return masquees;
}

/** Index de l'arche la plus proche : la salle qui compte pour les collisions et le passage, dans le hall. */
export function archeLaPlusProche(arches) {
  return arches.reduce((a, b) => (b.distance < (a?.distance ?? Infinity) ? b : a), null)?.index ?? null;
}
