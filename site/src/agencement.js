// Agencement des salles (spec §5) : module pur, sans Three.js, testé avec Vitest.
//
// Repère : x vers la droite, z vers le visiteur, y vers le haut ; unités en mètres.
// La salle est un rectangle centré sur l'origine, largeur (x) × profondeur (z).
// La porte est au milieu du mur sud (z = +profondeur/2) : on entre en regardant vers le nord.
// Les murs sont remplis dans le sens des aiguilles d'une montre en partant de la porte,
// chacun de gauche à droite quand on lui fait face : ouest, nord, est, puis mur sud de part et d'autre de la porte.

export const REGLES = Object.freeze({
  cotePlusLong: 1.2, // côté le plus long d'une oeuvre
  espaceMin: 1.5, // espace minimum entre deux oeuvres
  hauteurCentre: 1.55, // centre des oeuvres, à hauteur d'yeux
  hauteurMurs: 3.2,
  porteLargeur: 1.4,
  porteHauteur: 2.4,
  coteMin: 6, // plus petite salle : 6 m × 6 m
  maxAvantCouloir: 40, // au-delà, la salle s'allonge en couloir
  largeurCouloir: 7,
  decollementMur: 0.03, // les oeuvres sont posées juste devant le mur
});

/** Dimensions affichées d'une oeuvre : proportions respectées, côté le plus long = 1,2 m. */
export function tailleOeuvre(largeurPx, hauteurPx, cote = REGLES.cotePlusLong) {
  const l = Number(largeurPx) > 0 ? Number(largeurPx) : 1;
  const h = Number(hauteurPx) > 0 ? Number(hauteurPx) : 1;
  return l >= h ? { largeur: cote, hauteur: (cote * h) / l } : { largeur: (cote * l) / h, hauteur: cote };
}

/**
 * Segments de murs utilisables, dans l'ordre de remplissage.
 * Chaque segment : origine (début, à gauche quand on fait face au mur), direction de parcours,
 * longueur, et rotation Y d'un objet accroché qui regarde vers l'intérieur.
 */
function segments(largeur, profondeur, porte = REGLES.porteLargeur) {
  const L = largeur / 2;
  const P = profondeur / 2;
  const cotePorte = (largeur - porte) / 2 - 0.4; // 40 cm de mur entre la porte et une oeuvre
  const liste = [
    { mur: 'ouest', debut: [-L, P], dir: [0, -1], longueur: profondeur, rotation: Math.PI / 2 },
    { mur: 'nord', debut: [-L, -P], dir: [1, 0], longueur: largeur, rotation: 0 },
    { mur: 'est', debut: [L, -P], dir: [0, 1], longueur: profondeur, rotation: -Math.PI / 2 },
    { mur: 'sud-droite', debut: [L, P], dir: [-1, 0], longueur: cotePorte, rotation: Math.PI },
    { mur: 'sud-gauche', debut: [-L + cotePorte, P], dir: [-1, 0], longueur: cotePorte, rotation: Math.PI },
  ];
  return liste.filter((s) => s.longueur > 0);
}

/**
 * Remplit les segments avec des éléments de largeurs données, dans l'ordre.
 * Sur chaque segment, k éléments tiennent si somme(largeurs) + espace × k ≤ longueur ;
 * ils sont alors répartis régulièrement (écart égal entre eux, demi-écart aux bouts).
 * Renvoie null si tout ne tient pas.
 */
export function remplirSegments(largeurs, segs, espace) {
  const placements = [];
  let i = 0;
  for (const seg of segs) {
    let somme = 0;
    let k = 0;
    while (i + k < largeurs.length && somme + largeurs[i + k] + espace * (k + 1) <= seg.longueur + 1e-9) {
      somme += largeurs[i + k];
      k += 1;
    }
    if (k === 0) continue;
    const ecart = (seg.longueur - somme) / k;
    let t = ecart / 2;
    for (let j = 0; j < k; j += 1) {
      const centre = t + largeurs[i + j] / 2;
      placements.push({
        index: i + j,
        mur: seg.mur,
        x: seg.debut[0] + seg.dir[0] * centre,
        z: seg.debut[1] + seg.dir[1] * centre,
        rotation: seg.rotation,
        // Pour vérifier les espacements : position le long du mur.
        debutSurMur: t,
        finSurMur: t + largeurs[i + j],
      });
      t += largeurs[i + j] + ecart;
    }
    i += k;
    if (i >= largeurs.length) break;
  }
  return i >= largeurs.length ? placements : null;
}

/** Pousse un placement de quelques centimètres vers l'intérieur de la salle. */
function decoller(p, distance) {
  return { ...p, x: p.x + Math.sin(p.rotation) * distance, z: p.z + Math.cos(p.rotation) * distance };
}

/**
 * Agencement d'une salle : taille et position de chaque oeuvre.
 * @param {{largeur:number, hauteur:number}[]} oeuvres dimensions en pixels
 */
export function agencerSalle(oeuvres) {
  const tailles = oeuvres.map((o) => tailleOeuvre(o.largeur, o.hauteur));
  const largeurs = tailles.map((t) => t.largeur);
  const couloir = oeuvres.length > REGLES.maxAvantCouloir;

  let largeur = couloir ? REGLES.largeurCouloir : REGLES.coteMin;
  let profondeur = REGLES.coteMin;
  let placements = remplirSegments(largeurs, segments(largeur, profondeur), REGLES.espaceMin);
  // On agrandit d'un demi-mètre à la fois jusqu'à ce que tout tienne :
  // salle à peu près carrée (un peu plus profonde que large), ou couloir de largeur fixe.
  let garde = 0;
  while (!placements && garde < 1000) {
    if (couloir || profondeur <= largeur) profondeur += 0.5;
    else largeur += 0.5;
    placements = remplirSegments(largeurs, segments(largeur, profondeur), REGLES.espaceMin);
    garde += 1;
  }

  return {
    largeur,
    profondeur,
    hauteur: REGLES.hauteurMurs,
    couloir,
    porte: { mur: 'sud', centre: 0, x: 0, z: profondeur / 2, largeur: REGLES.porteLargeur, hauteur: REGLES.porteHauteur },
    // Point d'arrivée : juste après la porte, face au nord.
    depart: { x: 0, z: profondeur / 2 - 1.5, regard: 0 },
    oeuvres: (placements ?? []).map((p) => {
      const d = decoller(p, REGLES.decollementMur);
      return {
        index: p.index,
        mur: p.mur,
        x: d.x,
        y: REGLES.hauteurCentre,
        z: d.z,
        rotation: p.rotation,
        largeur: tailles[p.index].largeur,
        hauteur: tailles[p.index].hauteur,
        debutSurMur: p.debutSurMur,
        finSurMur: p.finSurMur,
      };
    }),
  };
}

/** Regard (lacet) tourné vers l'intérieur de la pièce, dos au mur donné. Lacet 0 = vers le nord (-z). */
export function regardDepuisMur(mur) {
  return { nord: Math.PI, sud: 0, est: Math.PI / 2, ouest: -Math.PI / 2 }[mur] ?? 0;
}

/** Point d'arrivée devant une porte, à une distance donnée, en regardant vers l'intérieur. */
export function departDevant(porte, largeur, profondeur, distance = 1.6) {
  const L = largeur / 2;
  const P = profondeur / 2;
  const positions = {
    nord: { x: porte.centre, z: -P + distance },
    sud: { x: porte.centre, z: P - distance },
    est: { x: L - distance, z: porte.centre },
    ouest: { x: -L + distance, z: porte.centre },
  };
  return { ...positions[porte.mur], regard: regardDepuisMur(porte.mur) };
}

export const REGLES_HALL = Object.freeze({ coteMin: 8, espacePortes: 1.6 });

/**
 * Hall d'entrée : une porte par salle, dans l'ordre du catalogue,
 * sur le mur nord (de gauche à droite), puis le mur est, puis le mur ouest.
 * On arrive près du mur sud, face au nord.
 */
export function agencerHall(nombreSalles) {
  const largeurs = Array(nombreSalles).fill(REGLES.porteLargeur);
  const segmentsHall = (largeur, profondeur) => {
    const L = largeur / 2;
    const P = profondeur / 2;
    const marge = 0.6; // pas de porte collée dans un angle
    return [
      { mur: 'nord', debut: [-L + marge, -P], dir: [1, 0], longueur: largeur - 2 * marge, rotation: 0 },
      { mur: 'est', debut: [L, -P + marge], dir: [0, 1], longueur: profondeur - 2 * marge - 2.5, rotation: -Math.PI / 2 },
      { mur: 'ouest', debut: [-L, P - marge - 2.5], dir: [0, -1], longueur: profondeur - 2 * marge - 2.5, rotation: Math.PI / 2 },
    ];
  };
  let largeur = REGLES_HALL.coteMin;
  let profondeur = REGLES_HALL.coteMin;
  let placements = remplirSegments(largeurs, segmentsHall(largeur, profondeur), REGLES_HALL.espacePortes);
  let garde = 0;
  while (!placements && garde < 1000) {
    if (largeur <= profondeur) largeur += 1;
    else profondeur += 1;
    placements = remplirSegments(largeurs, segmentsHall(largeur, profondeur), REGLES_HALL.espacePortes);
    garde += 1;
  }
  const portes = (placements ?? []).map((p) => ({
    index: p.index,
    mur: p.mur,
    centre: p.mur === 'nord' ? p.x : p.z,
    largeur: REGLES.porteLargeur,
    hauteur: REGLES.porteHauteur,
  }));
  return {
    largeur,
    profondeur,
    hauteur: REGLES.hauteurMurs,
    portes,
    oeuvres: [],
    depart: { x: 0, z: profondeur / 2 - 1.8, regard: 0 },
  };
}
