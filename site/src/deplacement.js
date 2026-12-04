// Règles de déplacement (spec §4) : module pur, sans DOM ni Three.js, testé avec Vitest.

export const VITESSE_MARCHE = 2.2; // m/s
export const VITESSE_ROTATION = 1.8; // rad/s, flèches gauche/droite
export const SENSIBILITE_GLISSER = 0.0045; // rad par pixel glissé
export const TANGAGE_MAX = 1.1; // on ne regarde pas plus haut/bas que ~63°
export const RAYON = 0.35; // le visiteur est un cylindre de 35 cm de rayon

const TOUCHES = {
  avant: ['ArrowUp', 'z', 'w'],
  arriere: ['ArrowDown', 's'],
  gauche: ['q', 'a'],
  droite: ['d'],
  tournerGauche: ['ArrowLeft'],
  tournerDroite: ['ArrowRight'],
};

/** Normalise une touche : flèches telles quelles, lettres en minuscules. */
export function nomTouche(evenement) {
  return evenement.key.length === 1 ? evenement.key.toLowerCase() : evenement.key;
}

/** Vrai si la touche sert au déplacement (pour empêcher le défilement de la page). */
export function estToucheDeplacement(nom) {
  return Object.values(TOUCHES).some((liste) => liste.includes(nom));
}

/**
 * Intention de déplacement à partir des touches enfoncées.
 * avant/cote dans [-1, 1] (cote > 0 vers la droite), tourner > 0 vers la gauche.
 */
export function intentionClavier(enfoncees) {
  const a = (nom) => TOUCHES[nom].some((t) => enfoncees.has(t));
  return {
    avant: (a('avant') ? 1 : 0) - (a('arriere') ? 1 : 0),
    cote: (a('droite') ? 1 : 0) - (a('gauche') ? 1 : 0),
    tourner: (a('tournerGauche') ? 1 : 0) - (a('tournerDroite') ? 1 : 0),
  };
}

/**
 * Déplacement dans le plan pour un regard (lacet) donné. Lacet 0 = on regarde vers -z (le nord).
 * Renvoie le déplacement [dx, dz] pour avant/cote, en mètres.
 */
export function pas(lacet, avant, cote, distance) {
  const norme = Math.hypot(avant, cote);
  if (norme === 0) return [0, 0];
  const a = avant / Math.max(1, norme);
  const c = cote / Math.max(1, norme);
  const dx = (-Math.sin(lacet) * a + Math.cos(lacet) * c) * distance;
  const dz = (-Math.cos(lacet) * a - Math.sin(lacet) * c) * distance;
  return [dx, dz];
}

/** Garde le tangage dans des limites confortables. */
export function limiterTangage(t) {
  return Math.max(-TANGAGE_MAX, Math.min(TANGAGE_MAX, t));
}

/**
 * Collisions avec les murs : la position est ramenée dans la salle (moins le rayon du visiteur),
 * sauf dans l'embrasure d'une porte, où l'on peut avancer jusqu'à la franchir.
 * @param {{x:number,z:number}} position
 * @param {{minX:number,maxX:number,minZ:number,maxZ:number}} limites
 * @param {{mur:string, centre:number, largeur:number}[]} portes
 * @returns {{x:number, z:number, porte: object|null}} porte franchie, le cas échéant
 */
export function limiter(position, limites, portes = [], rayon = RAYON) {
  const DEPASSEMENT = 0.6; // de quoi passer l'épaisseur du mur
  const montant = rayon * 0.6; // marge contre les montants de la porte
  // Pour chaque mur : coordonnée latérale (le long du mur), profondeur (vers l'extérieur), plan du mur.
  const murs = {
    sud: { lat: 'x', prof: 'z', signe: 1, plan: limites.maxZ },
    nord: { lat: 'x', prof: 'z', signe: -1, plan: limites.minZ },
    est: { lat: 'z', prof: 'x', signe: 1, plan: limites.maxX },
    ouest: { lat: 'z', prof: 'x', signe: -1, plan: limites.minX },
  };
  const p = { x: position.x, z: position.z };

  // 1. Dans l'embrasure d'une porte : on reste entre les montants, et on peut la franchir.
  for (const porte of portes) {
    const m = murs[porte.mur];
    if (!m) continue;
    const auDela = (p[m.prof] - m.plan) * m.signe; // > 0 : au-delà du plan du mur
    const ecart = Math.abs(p[m.lat] - porte.centre);
    if (auDela > -rayon && ecart <= porte.largeur / 2) {
      p[m.lat] = Math.max(porte.centre - porte.largeur / 2 + montant, Math.min(porte.centre + porte.largeur / 2 - montant, p[m.lat]));
      p[m.prof] = m.plan + m.signe * Math.min(auDela, DEPASSEMENT);
      return { x: p.x, z: p.z, porte: auDela > 0.15 ? porte : null };
    }
  }

  // 2. Ailleurs : on reste dans la salle.
  let x = Math.max(limites.minX + rayon, Math.min(limites.maxX - rayon, p.x));
  let z = Math.max(limites.minZ + rayon, Math.min(limites.maxZ - rayon, p.z));

  // 3. Angles coupés (hall) : on reste de ce côté-ci du pan de mur en diagonale.
  if (limites.panCoupe > 0) {
    const L = (limites.maxX - limites.minX) / 2;
    const P = (limites.maxZ - limites.minZ) / 2;
    const cx = (limites.maxX + limites.minX) / 2;
    const cz = (limites.maxZ + limites.minZ) / 2;
    const borne = (L + P - limites.panCoupe) / Math.SQRT2 - rayon; // distance du centre au pan, le long de la diagonale
    const sx = Math.sign(x - cx) || 1;
    const sz = Math.sign(z - cz) || 1;
    const d = ((x - cx) * sx + (z - cz) * sz) / Math.SQRT2;
    if (d > borne) {
      x -= ((d - borne) * sx) / Math.SQRT2;
      z -= ((d - borne) * sz) / Math.SQRT2;
    }
  }

  // 4. Obstacles ronds (sculpture, guide) : on en fait le tour.
  for (const o of limites.obstacles ?? []) {
    const dx = x - o.x;
    const dz = z - o.z;
    const distance = Math.hypot(dx, dz);
    const mini = o.rayon + rayon;
    if (distance < mini) {
      // Pile au centre : on ressort vers le sud (côté d'où l'on vient d'habitude).
      const ux = distance > 1e-6 ? dx / distance : 0;
      const uz = distance > 1e-6 ? dz / distance : 1;
      x = o.x + ux * mini;
      z = o.z + uz * mini;
    }
  }
  return { x, z, porte: null };
}

/**
 * Rapproche en douceur la position d'une cible (double-clic ou toucher au sol).
 * Ralentit à l'arrivée ; renvoie null une fois arrivé.
 */
export function versCible(position, cible, dt, vitesse = VITESSE_MARCHE * 1.3) {
  const dx = cible.x - position.x;
  const dz = cible.z - position.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 0.03) return null;
  const avance = Math.min(distance, Math.max(0.4, Math.min(vitesse, distance * 2.5)) * dt);
  return { x: position.x + (dx / distance) * avance, z: position.z + (dz / distance) * avance };
}

/** Un appui court sans bouger est un clic/toucher, pas un glisser. */
export function estUnToucher(depart, arrivee, dureeMs) {
  return Math.hypot(arrivee.x - depart.x, arrivee.y - depart.y) < 8 && dureeMs < 450;
}
