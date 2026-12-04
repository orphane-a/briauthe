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

export const REGLES_HALL = Object.freeze({
  largeurMin: 10, // le hall est plus vaste que les salles, un peu plus profond que large (maquette 02)
  profondeurMin: 13,
  hauteur: 4.4,
  porteLargeur: 2.2, // grandes arches
  porteHauteur: 3.2,
  espacePortes: 1.8,
  panCoupe: 1.6, // angles coupés : le hall est presque octogonal
  rayonSculpture: 1.05, // sculpture un peu au-delà du centre, qu'on contourne
  reculSculpture: 1.2,
});

/**
 * Répartition des salles sur les trois murs face au visiteur : gauche (ouest), fond (nord), droite (est).
 * Une salle seule va au fond ; deux salles se font face à gauche et à droite ; au-delà, on équilibre.
 */
export function repartitionHall(nombreSalles) {
  const base = Math.floor(nombreSalles / 3);
  const reste = nombreSalles % 3;
  return {
    ouest: base + (reste === 2 ? 1 : 0),
    nord: base + (reste === 1 ? 1 : 0),
    est: base + (reste === 2 ? 1 : 0),
  };
}

/**
 * Hall d'entrée : une arche par salle, dans l'ordre du catalogue et de gauche à droite pour le visiteur
 * qui arrive : mur ouest (du plus proche au plus loin), mur nord, puis mur est (du plus loin au plus proche).
 * On arrive près du mur sud, face au nord ; une sculpture occupe le centre.
 */
export function agencerHall(nombreSalles) {
  const R = REGLES_HALL;
  const nb = repartitionHall(nombreSalles);
  // Longueur de mur nécessaire pour k arches, pans coupés compris.
  const besoin = (k) => k * R.porteLargeur + (k + 1) * R.espacePortes + 2 * R.panCoupe;
  const largeur = Math.max(R.largeurMin, Math.ceil(besoin(nb.nord)));
  const profondeur = Math.max(R.profondeurMin, Math.ceil(besoin(Math.max(nb.ouest, nb.est))));

  // Centres des arches, groupées au milieu du mur, dans le sens de lecture du visiteur.
  const centres = (k, sens) => {
    const total = k * R.porteLargeur + (k - 1) * R.espacePortes;
    return Array.from({ length: k }, (_, i) => sens * (-total / 2 + R.porteLargeur / 2 + i * (R.porteLargeur + R.espacePortes)));
  };
  // Les arches des côtés sont repoussées vers le fond, pour qu'on les voie dès l'arrivée (maquette 02).
  const kCote = Math.max(nb.ouest, nb.est);
  const totalCote = kCote * R.porteLargeur + (kCote - 1) * R.espacePortes;
  const jeu = profondeur / 2 - R.panCoupe - R.espacePortes - totalCote / 2;
  const recul = Math.max(0, Math.min(jeu, profondeur * 0.15));
  const places = [
    ...centres(nb.ouest, -1).map((centre) => ({ mur: 'ouest', centre: centre - recul })), // z décroissant : du proche au lointain
    ...centres(nb.nord, 1).map((centre) => ({ mur: 'nord', centre })), // x croissant
    ...centres(nb.est, 1).map((centre) => ({ mur: 'est', centre: centre - recul })), // z croissant : du lointain au proche
  ];
  const portes = places.map((p, index) => ({
    index, ...p, largeur: R.porteLargeur, hauteur: R.porteHauteur,
  }));

  return {
    largeur,
    profondeur,
    hauteur: R.hauteur,
    portes,
    oeuvres: [],
    panCoupe: R.panCoupe,
    obstacles: [{ x: 0, z: -R.reculSculpture, rayon: R.rayonSculpture }],
    depart: { x: 0, z: profondeur / 2 - 1.3, regard: 0 },
  };
}

export const REGLES_PORTE_ENTREE = Object.freeze({
  hauteur: 2.6, // du pied des poteaux (bas de l'image) au haut de l'arc
  decollement: 0.03, // comme les oeuvres : juste devant la plinthe (2 cm), pour éviter le scintillement
  basPorte: 35 / 1526, // dans l'image, le bas de la porte est au-dessus du pied des poteaux (≈ 6 cm)
  margeCote: 0.3, // jeu minimum entre la porte et un pan coupé
  margePlaque: 0.15, // entre le haut de la porte et le bas de la plaque
  margeCorniche: 0.15, // la corniche occupe les 15 derniers centimètres des murs
  plaqueLargeur: 3.4,
  plaqueRatio: 3.17,
});

/**
 * Porte d'entrée décorative du hall, au centre du mur sud, et place de la plaque « Galerie Briauthé ».
 * La porte n'est pas un passage : elle n'entre jamais dans hall.portes.
 * @param {{largeur:number, profondeur:number, hauteur:number, panCoupe?:number, portes:{mur:string}[]}} hall
 * @param {number} [ratio] largeur / hauteur de l'image (inconnu tant qu'elle n'est pas chargée)
 */
export function placerPorteEntree(hall, ratio = 982 / 1526) {
  const R = REGLES_PORTE_ENTREE;
  const r = Number(ratio) > 0 ? Number(ratio) : 982 / 1526;
  const sousCorniche = hall.hauteur - R.margeCorniche;
  const plaqueHauteur = R.plaqueLargeur / R.plaqueRatio;
  const plaqueAuSud = hall.portes.some((p) => p.mur === 'nord');
  // Place libre entre les deux pans coupés du mur sud ; au-dessus, la plaque quand elle est au sud.
  const largeurLibre = hall.largeur - 2 * (hall.panCoupe ?? 0) - 2 * R.margeCote;
  const hauteurLibre = sousCorniche - (plaqueAuSud ? R.margePlaque + plaqueHauteur + 0.05 : 0.3);
  const hauteur = Math.min(R.hauteur, hauteurLibre, largeurLibre / r);
  const largeur = hauteur * r;
  const basPorte = hauteur * R.basPorte;
  const porte = {
    mur: 'sud',
    x: 0,
    y: hauteur / 2,
    z: hall.profondeur / 2 - R.decollement,
    rotation: Math.PI,
    largeur,
    hauteur,
    // Seuil anthracite derrière l'image, du mur jusqu'à elle : il comble l'écart sous la porte,
    // les pieds des poteaux restent devant.
    seuil: { largeur: largeur - 0.01, hauteur: basPorte, saillie: R.decollement - 0.002 },
  };
  const plaque = plaqueAuSud
    ? { mur: 'sud', centre: 0, y: hauteur + R.margePlaque + plaqueHauteur / 2, largeur: R.plaqueLargeur, hauteur: plaqueHauteur }
    : { mur: 'nord', centre: 0, y: hall.hauteur * 0.62, largeur: R.plaqueLargeur, hauteur: plaqueHauteur };
  return { porte, plaque };
}

export const REGLES_MUR_SUD = Object.freeze({
  demiZoneCentrale: 1.95, // la porte et la plaque (3,4 m) dans une zone centrale lisse
  pilastre: 0.14, // largeur des pilastres qui bordent la zone centrale
  marge: 0.18, // jeu entre un panneau et ce qui l'entoure
  largeurPanneauMax: 1.8, // au-delà, on divise en plusieurs panneaux
  basPanneau: 0.3, // au-dessus de la plinthe
  frise: 0.35, // bandeau sous la corniche
});

/**
 * Décor mouluré du mur sud du hall (image d'Anne) : zone centrale lisse pour la porte et la plaque,
 * bordée de deux pilastres ; panneaux moulurés de part et d'autre ; frise sous la corniche.
 * Tout reste entre les deux pans coupés. Positions en x le long du mur, hauteurs en y.
 */
export function decorMurSud(hall) {
  const R = REGLES_MUR_SUD;
  const bord = hall.largeur / 2 - (hall.panCoupe ?? 0); // fin du mur droit, avant le pan coupé
  const sousCorniche = hall.hauteur - REGLES_PORTE_ENTREE.margeCorniche;
  const yFrise = sousCorniche - R.frise;
  const pilastres = [-1, 1].map((s) => ({ x: s * (R.demiZoneCentrale + R.pilastre / 2), largeur: R.pilastre }));
  const debut = R.demiZoneCentrale + R.pilastre + R.marge;
  const fin = bord - R.marge;
  const panneaux = [];
  const dispo = fin - debut;
  if (dispo > 0.5) {
    const n = Math.ceil(dispo / R.largeurPanneauMax);
    const largeur = (dispo - (n - 1) * R.marge) / n;
    for (let i = 0; i < n; i += 1) {
      const centre = debut + largeur / 2 + i * (largeur + R.marge);
      for (const s of [-1, 1]) {
        panneaux.push({ x: s * centre, largeur, bas: R.basPanneau, haut: yFrise - R.marge });
      }
    }
  }
  return { pilastres, panneaux, frise: { y: yFrise, debut: -bord, fin: bord }, hautPilastre: yFrise };
}
