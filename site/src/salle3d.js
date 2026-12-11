// Construction 3D d'une salle à partir de son agencement, dans l'esprit des maquettes :
// murs crème éclairés chaud, sol en béton ciré (avec reflets sur ordinateur), passages en arche
// qui laissent deviner la salle voisine, pan de mur bordeaux, oeuvres dans un cadre en bois clair
// avec passe-partout, halos des spots, rails de spots ou anneau lumineux au plafond.
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TextureLoader,
  TorusGeometry,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { decorMurSud, placerPorteEntree } from './agencement.js';
import { estNouvelle } from './catalogue.js';
import { textureBeton, textureHalo, textureLueurAnneau } from './decor3d.js';
import { urlSilhouette } from './personnage.js';
import { SAS } from './passage.js';
import { COULEURS } from './rendu.js';
import { texteCartel, textePanneau } from './textes.js';

const EPAISSEUR_MUR = SAS.epaisseurMur;
const PROFONDEUR_APERCU = 1.4; // profondeur de la salle devinée derrière une arche

/** Assombrit doucement le bas des murs, comme sous un éclairage venu du plafond. */
function degradeVertical(materiau, hauteur) {
  materiau.onBeforeCompile = (shader) => {
    shader.uniforms.hauteurMur = { value: hauteur };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vHauteur;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvHauteur = (modelMatrix * vec4(transformed, 1.0)).y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHauteur;\nuniform float hauteurMur;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.86, 1.05, smoothstep(0.0, hauteurMur, vHauteur));');
  };
  materiau.customProgramCacheKey = () => 'degrade-mur';
  return materiau;
}

function matieres(hauteur, anisotropie, reflets) {
  const beton = textureBeton(anisotropie);
  const halo = textureHalo();
  return {
    textures: [beton, halo],
    beton,
    mur: degradeVertical(new MeshLambertMaterial({ color: 0xece6dd }), hauteur),
    accent: degradeVertical(new MeshLambertMaterial({ color: COULEURS.bordeaux }), hauteur),
    sol: new MeshStandardMaterial({
      map: beton,
      roughness: 0.32,
      metalness: 0,
      // Sur ordinateur, le sol laisse voir le reflet dessous : il devient légèrement transparent.
      transparent: reflets,
      opacity: reflets ? 0.86 : 1,
    }),
    solApercu: new MeshStandardMaterial({ map: beton, roughness: 0.32, metalness: 0 }),
    // Le plafond reçoit la lumière des spots et de l'anneau : teinte claire fixe, sans dépendre de l'éclairage.
    plafond: new MeshBasicMaterial({ color: 0xe6dfd4 }),
    plafondSas: new MeshBasicMaterial({ color: 0xe6dfd4, side: DoubleSide }),
    murSas: degradeVertical(new MeshLambertMaterial({ color: 0xece6dd, side: DoubleSide }), hauteur),
    corniche: new MeshLambertMaterial({ color: 0xf6f2eb }),
    plinthe: new MeshLambertMaterial({ color: 0xe2dbd0 }),
    bois: new MeshLambertMaterial({ color: 0xc9a878 }),
    passePartout: new MeshBasicMaterial({ color: 0xf7f4ee, toneMapped: false }),
    halo: new MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, toneMapped: false }),
    rail: new MeshLambertMaterial({ color: 0xf4f1ec }),
    spot: new MeshLambertMaterial({ color: 0xfaf8f4 }),
    lumiere: new MeshBasicMaterial({ color: 0xfff6e8, toneMapped: false }),
    cable: new MeshBasicMaterial({ color: 0x8a8580 }),
    // Cible cliquable des passages : invisible, mais touchée par le rayon.
    cible: new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide }),
  };
}

/** Position et rotation d'un objet posé contre un mur, face à l'intérieur. */
export function poseContreMur(mur, centre, largeur, profondeur, decalage = 0.02) {
  const L = largeur / 2;
  const P = profondeur / 2;
  switch (mur) {
    case 'nord': return { x: centre, z: -P + decalage, rotation: 0 };
    case 'sud': return { x: centre, z: P - decalage, rotation: Math.PI };
    case 'ouest': return { x: -L + decalage, z: centre, rotation: Math.PI / 2 };
    default: return { x: L - decalage, z: centre, rotation: -Math.PI / 2 };
  }
}

/** Plan posé contre un mur (face à la salle), centré en (centre, y). */
function planSurMur(groupe, geo, matiere, mur, centre, y, largeur, profondeur, decalage) {
  const pose = poseContreMur(mur, centre, largeur, profondeur, decalage);
  const mesh = new Mesh(geo, matiere);
  mesh.position.set(pose.x, y, pose.z);
  mesh.rotation.y = pose.rotation;
  groupe.add(mesh);
  return mesh;
}

/**
 * Murs, ouvertures en arche, corniche et plinthe.
 * Une ouverture : { mur, centre (coordonnée le long du mur), largeur, hauteur }.
 * accents : { mur, debut, fin } portions de mur peintes en bordeaux.
 */
function construireMurs(groupe, m, largeur, profondeur, hauteur, ouvertures, accents) {
  const L = largeur / 2;
  const P = profondeur / 2;
  const murs = [
    { nom: 'nord', long: largeur, fixe: -P - EPAISSEUR_MUR / 2, axe: 'x' },
    { nom: 'sud', long: largeur, fixe: P + EPAISSEUR_MUR / 2, axe: 'x' },
    { nom: 'ouest', long: profondeur, fixe: -L - EPAISSEUR_MUR / 2, axe: 'z' },
    { nom: 'est', long: profondeur, fixe: L + EPAISSEUR_MUR / 2, axe: 'z' },
  ];
  const bloc = (mur, debut, fin, bas, haut, matiere, epaisseur = EPAISSEUR_MUR, decalage = 0) => {
    const l = fin - debut;
    if (l <= 0.001 || haut - bas <= 0.001) return;
    const geo = mur.axe === 'x' ? new BoxGeometry(l, haut - bas, epaisseur) : new BoxGeometry(epaisseur, haut - bas, l);
    const mesh = new Mesh(geo, matiere);
    const c = (debut + fin) / 2;
    const signe = Math.sign(mur.fixe);
    const fixe = mur.fixe - signe * decalage;
    if (mur.axe === 'x') mesh.position.set(c, (bas + haut) / 2, fixe);
    else mesh.position.set(fixe, (bas + haut) / 2, c);
    groupe.add(mesh);
  };
  // Coupe un intervalle du mur selon les portions bordeaux, pour peindre chaque morceau de la bonne couleur.
  const peindre = (mur, debut, fin, bas, haut) => {
    const zones = accents.filter((a) => a.mur === mur.nom && a.fin > debut && a.debut < fin).sort((a, b) => a.debut - b.debut);
    let curseur = debut;
    for (const z of zones) {
      bloc(mur, curseur, Math.max(curseur, z.debut), bas, haut, m.mur);
      bloc(mur, Math.max(curseur, z.debut), Math.min(fin, z.fin), bas, haut, m.accent);
      curseur = Math.min(fin, z.fin);
    }
    bloc(mur, curseur, fin, bas, haut, m.mur);
  };
  const estAccent = (mur, x) => accents.some((a) => a.mur === mur && a.debut <= x && x <= a.fin);

  for (const mur of murs) {
    // Les murs est/ouest s'arrêtent aux murs nord/sud ; nord/sud débordent pour fermer les angles.
    const ext = mur.axe === 'x' ? mur.long / 2 + EPAISSEUR_MUR : mur.long / 2;
    const trous = ouvertures.filter((o) => o.mur === mur.nom).sort((a, b) => a.centre - b.centre);
    let curseur = -ext;
    for (const t of trous) {
      peindre(mur, curseur, t.centre - t.largeur / 2, 0, hauteur);
      peindre(mur, t.centre - t.largeur / 2, t.centre + t.largeur / 2, t.hauteur, hauteur); // au-dessus du passage
      curseur = t.centre + t.largeur / 2;
    }
    peindre(mur, curseur, ext, 0, hauteur);

    // Corniche en haut des murs
    bloc(mur, -mur.long / 2, mur.long / 2, hauteur - 0.11, hauteur, m.corniche, 0.1, EPAISSEUR_MUR / 2 + 0.05);
    bloc(mur, -mur.long / 2, mur.long / 2, hauteur - 0.15, hauteur - 0.11, m.corniche, 0.05, EPAISSEUR_MUR / 2 + 0.025);

    // Plinthe discrète, interrompue aux passages
    let debut = -mur.long / 2;
    for (const t of trous) {
      bloc(mur, debut, t.centre - t.largeur / 2, 0, 0.08, m.plinthe, 0.02, EPAISSEUR_MUR / 2 + 0.01);
      debut = t.centre + t.largeur / 2;
    }
    bloc(mur, debut, mur.long / 2, 0, 0.08, m.plinthe, 0.02, EPAISSEUR_MUR / 2 + 0.01);
  }

  // Arches : le haut rectangulaire de chaque ouverture est comblé par deux écoinçons arrondis.
  for (const t of ouvertures) {
    const r = t.largeur / 2;
    const droit = t.hauteur - r;
    const forme = new Shape();
    forme.moveTo(-r, t.hauteur);
    forme.lineTo(-r, droit);
    forme.absarc(0, droit, r, Math.PI, 0, true);
    forme.lineTo(r, t.hauteur);
    forme.lineTo(-r, t.hauteur);
    const geo = new ExtrudeGeometry(forme, { depth: EPAISSEUR_MUR, bevelEnabled: false, curveSegments: 24 });
    geo.translate(0, 0, -EPAISSEUR_MUR / 2);
    const arche = new Mesh(geo, estAccent(t.mur, t.centre) ? m.accent : m.mur);
    const pose = poseContreMur(t.mur, t.centre, largeur, profondeur, -EPAISSEUR_MUR / 2);
    arche.position.set(pose.x, 0, pose.z);
    arche.rotation.y = pose.rotation;
    groupe.add(arche);
  }
}

/** Petite salle éclairée devinée derrière une arche (on ne peut pas y entrer : c'est un décor). */
function construireApercu(groupe, m, porte, largeur, profondeur) {
  const apercu = new Group();
  const l = porte.largeur + 0.6;
  const h = porte.hauteur + 0.3;
  const d = Math.max(PROFONDEUR_APERCU, porte.largeur * 1.1);
  const s = Math.min(1.5, porte.largeur / 1.4); // grandes arches du hall : oeuvre suggérée plus grande
  const ajouter = (geo, matiere, x, y, z, rx = 0, ry = 0) => {
    const mesh = new Mesh(geo, matiere);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0);
    apercu.add(mesh);
  };
  // Repère local : z vers la salle, l'aperçu s'étend en z négatif derrière le mur.
  const fond = -EPAISSEUR_MUR - d;
  // Sol et plafond passent aussi sous l'épaisseur du mur, pour ne pas laisser de bande sombre au seuil.
  const total = EPAISSEUR_MUR + d;
  ajouter(new PlaneGeometry(porte.largeur, EPAISSEUR_MUR), m.solApercu, 0, 0.002, -EPAISSEUR_MUR / 2, -Math.PI / 2);
  ajouter(new PlaneGeometry(l, d), m.solApercu, 0, 0.002, -EPAISSEUR_MUR - d / 2, -Math.PI / 2);
  ajouter(new PlaneGeometry(l, total), m.plafond, 0, h, -total / 2, Math.PI / 2);
  ajouter(new PlaneGeometry(l, h), m.mur, 0, h / 2, fond);
  ajouter(new PlaneGeometry(d, h), m.mur, -l / 2, h / 2, -EPAISSEUR_MUR - d / 2, 0, Math.PI / 2);
  ajouter(new PlaneGeometry(d, h), m.mur, l / 2, h / 2, -EPAISSEUR_MUR - d / 2, 0, -Math.PI / 2);
  // Une oeuvre suggérée au fond, dans son halo.
  ajouter(new PlaneGeometry(1.5 * s, 1.7 * s), m.halo, 0, 1.75 * Math.sqrt(s), fond + 0.005);
  ajouter(new BoxGeometry(0.62 * s, 0.8 * s, 0.03), m.bois, 0, 1.5 * Math.sqrt(s), fond + 0.02);
  ajouter(new PlaneGeometry(0.56 * s, 0.74 * s), new MeshBasicMaterial({ color: porte.miseEnAvant ? 0x7a2a36 : 0x6f6a63 }), 0, 1.5 * Math.sqrt(s), fond + 0.036);

  const pose = poseContreMur(porte.mur, porte.centre, largeur, profondeur, 0);
  apercu.position.set(pose.x, 0, pose.z);
  apercu.rotation.y = pose.rotation;
  groupe.add(apercu);
  return apercu;
}

/** Quadrilatère à partir de quatre coins [x, y, z], dans l'ordre. */
function quad(coins) {
  const geo = new BufferGeometry();
  const [a, b, c, d] = coins;
  geo.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sas entre l'arche du hall et la porte de la salle (ticket 106) : un couloir d'un mètre qui se resserre
 * de la largeur de l'arche à celle de la porte, construit avec la salle, derrière son mur sud.
 */
function construireSas(groupe, m, porte, profondeur, arche) {
  const z0 = profondeur / 2; // plan intérieur du mur sud de la salle
  const zSalle = z0 + EPAISSEUR_MUR; // face extérieure du mur de la salle
  const zHall = zSalle + SAS.longueur; // face extérieure du mur du hall
  const zFin = zHall + EPAISSEUR_MUR; // plan intérieur du mur du hall
  const p = porte.largeur / 2;
  const a = arche.largeur / 2;
  const hp = porte.hauteur;
  const ha = arche.hauteur;
  const sas = new Group();
  // Sol (sous les deux épaisseurs de mur aussi), plafond en pente, et deux murs qui se resserrent.
  const sol = new Mesh(new PlaneGeometry(2 * a + 0.4, zFin - z0), m.solApercu);
  sol.rotation.x = -Math.PI / 2;
  sol.position.set(0, 0.001, (z0 + zFin) / 2);
  sol.userData.sol = true;
  sas.add(sol);
  sas.add(new Mesh(quad([[-a, ha, zHall], [a, ha, zHall], [p, hp, zSalle], [-p, hp, zSalle]]), m.plafondSas));
  sas.add(new Mesh(quad([[-a, 0, zHall], [-p, 0, zSalle], [-p, hp, zSalle], [-a, ha, zHall]]), m.murSas));
  sas.add(new Mesh(quad([[a, 0, zHall], [a, ha, zHall], [p, hp, zSalle], [p, 0, zSalle]]), m.murSas));
  groupe.add(sas);
  return { groupe: sas, sol };
}

function construireOeuvre(m, place, oeuvre, maintenant, anisotropie) {
  const groupe = new Group();
  groupe.position.set(place.x, place.y, place.z);
  groupe.rotation.y = place.rotation;

  // Halo du spot sur le mur, un peu au-dessus de l'oeuvre.
  const halo = new Mesh(new PlaneGeometry(place.largeur + 1.5, place.hauteur + 1.7), m.halo);
  halo.position.set(0, 0.22, -0.02);
  groupe.add(halo);

  // Cadre fin en bois clair, passe-partout crème, puis l'image.
  const cadre = new Mesh(new BoxGeometry(place.largeur + 0.2, place.hauteur + 0.2, 0.04), m.bois);
  cadre.position.z = 0.02;
  groupe.add(cadre);
  const passePartout = new Mesh(new PlaneGeometry(place.largeur + 0.16, place.hauteur + 0.16), m.passePartout);
  passePartout.position.z = 0.041;
  groupe.add(passePartout);

  const matiereImage = new MeshBasicMaterial({ color: COULEURS.grisClair, toneMapped: false });
  const image = new Mesh(new PlaneGeometry(place.largeur, place.hauteur), matiereImage);
  image.position.z = 0.043;
  image.userData.oeuvre = oeuvre;
  groupe.add(image);

  const cartel = new Mesh(
    new PlaneGeometry(0.25, 0.1),
    new MeshBasicMaterial({ map: texteCartel(oeuvre.titre, estNouvelle(oeuvre.ajoutee_le, maintenant), anisotropie), toneMapped: false }),
  );
  cartel.position.set(place.largeur / 2 + 0.3, 1.25 - place.y, 0.01);
  cartel.userData.oeuvre = oeuvre;
  groupe.add(cartel);

  return { groupe, image, cartel, matiereImage };
}

/** Rails de spots le long des murs garnis, un spot tourné vers chaque oeuvre. */
function construireRails(groupe, m, agencement) {
  const { largeur, profondeur, hauteur } = agencement;
  const ecart = 1.3; // distance du rail au mur
  const yRail = hauteur - 0.03;
  const murs = new Set(agencement.oeuvres.map((o) => o.mur.replace(/-.*/, '')));
  for (const mur of murs) {
    const long = (mur === 'nord' || mur === 'sud' ? largeur : profondeur) - 2 * ecart;
    if (long <= 0) continue;
    const pose = poseContreMur(mur, 0, largeur, profondeur, ecart);
    const rail = new Mesh(new BoxGeometry(long, 0.03, 0.04), m.rail);
    rail.position.set(pose.x, yRail, pose.z);
    rail.rotation.y = pose.rotation;
    groupe.add(rail);
  }
  const geoCorps = new CylinderGeometry(0.045, 0.06, 0.16, 12);
  const geoFace = new CylinderGeometry(0.052, 0.052, 0.005, 12);
  for (const o of agencement.oeuvres) {
    const mur = o.mur.replace(/-.*/, '');
    const centre = mur === 'nord' || mur === 'sud' ? o.x : o.z;
    const pose = poseContreMur(mur, centre, largeur, profondeur, ecart);
    const spot = new Group();
    spot.position.set(pose.x, yRail - 0.1, pose.z);
    spot.rotation.y = pose.rotation;
    // Tourné vers le mur (z négatif en local) et vers le bas.
    const tete = new Group();
    tete.rotation.x = -Math.PI / 2 - 0.55;
    tete.add(new Mesh(geoCorps, m.spot));
    const face = new Mesh(geoFace, m.lumiere);
    face.position.y = -0.08;
    tete.add(face);
    spot.add(tete);
    groupe.add(spot);
  }
}

/** Anneau lumineux suspendu au centre du hall. */
function construireAnneau(groupe, m, largeur, profondeur, hauteur, textures) {
  const rayon = Math.min(largeur, profondeur) * 0.24;
  const y = hauteur - 0.28;
  const anneau = new Mesh(new TorusGeometry(rayon, 0.035, 10, 120), m.lumiere);
  anneau.rotation.x = Math.PI / 2;
  anneau.position.y = y;
  groupe.add(anneau);
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const cable = new Mesh(new CylinderGeometry(0.004, 0.004, hauteur - y, 4), m.cable);
    cable.position.set(Math.cos(a) * rayon, (y + hauteur) / 2, Math.sin(a) * rayon);
    groupe.add(cable);
  }
  const lueurTexture = textureLueurAnneau();
  textures.push(lueurTexture);
  const lueur = new Mesh(
    new PlaneGeometry(rayon * 2.9, rayon * 2.9),
    new MeshBasicMaterial({ map: lueurTexture, transparent: true, depthWrite: false, toneMapped: false }),
  );
  lueur.rotation.x = Math.PI / 2;
  lueur.position.y = hauteur - 0.005;
  groupe.add(lueur);
}

/** Angles coupés du hall : quatre pans de mur en diagonale, avec corniche et plinthe. */
function construirePansCoupes(groupe, m, largeur, profondeur, hauteur, pan) {
  const L = largeur / 2;
  const P = profondeur / 2;
  const longueur = pan * Math.SQRT2;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const coin = new Group();
    // Milieu du pan, et rotation pour que la face avant (z local) regarde le centre du hall.
    coin.position.set(sx * (L - pan / 2), 0, sz * (P - pan / 2));
    coin.rotation.y = Math.atan2(-sx, -sz);
    const ajouter = (geo, matiere, y, z) => {
      const mesh = new Mesh(geo, matiere);
      mesh.position.set(0, y, z);
      coin.add(mesh);
    };
    ajouter(new BoxGeometry(longueur + 0.1, hauteur, EPAISSEUR_MUR), m.mur, hauteur / 2, -EPAISSEUR_MUR / 2);
    ajouter(new BoxGeometry(longueur, 0.11, 0.1), m.corniche, hauteur - 0.055, 0.05);
    ajouter(new BoxGeometry(longueur, 0.04, 0.05), m.corniche, hauteur - 0.13, 0.025);
    ajouter(new BoxGeometry(longueur, 0.08, 0.02), m.plinthe, 0.04, 0.01);
    groupe.add(coin);
  }
}

/** Sculpture du hall : deux cadres de poutres bordeaux entrelacés, sur un socle hexagonal. */
function construireSculpture(groupe, { x, z, rayon }) {
  const echelle = rayon / 1.35;
  const matiere = new MeshStandardMaterial({ color: 0x7a1c2c, roughness: 0.55, metalness: 0.05 });
  const sculpture = new Group();
  const socle = new Mesh(new CylinderGeometry(rayon - 0.1, rayon - 0.05, 0.16, 6), matiere);
  socle.position.y = 0.08;
  sculpture.add(socle);
  const cadre = (cote, epaisseur) => {
    const g = new Group();
    const poutre = new BoxGeometry(cote + epaisseur, epaisseur, epaisseur);
    for (let i = 0; i < 4; i += 1) {
      const b = new Mesh(poutre, matiere);
      const a = (i * Math.PI) / 2;
      b.position.set(Math.sin(a) * (cote / 2), Math.cos(a) * (cote / 2), 0);
      b.rotation.z = -a;
      g.add(b);
    }
    return g;
  };
  const grand = cadre(1.25, 0.26);
  grand.position.set(0.15, 1.18, 0);
  grand.rotation.set(0, 0.35, Math.PI / 4);
  sculpture.add(grand);
  const petit = cadre(0.8, 0.24);
  petit.position.set(-0.45, 0.62, 0.15);
  petit.rotation.set(0.25, -0.7, 0.5);
  sculpture.add(petit);
  sculpture.rotation.y = -0.25;
  sculpture.position.set(x, 0, z);
  sculpture.scale.setScalar(echelle);
  groupe.add(sculpture);
}

/** Lieu où se tient la guide : à droite du visiteur qui arrive, un peu en avant. */
export function placeGuide(agencement) {
  const L = agencement.largeur / 2;
  const P = agencement.profondeur / 2;
  if (!agencement.oeuvres.length) return { x: Math.min(2.6, L - 2), z: 1.3 }; // hall : à côté de la sculpture
  const x = Math.min(1.7, L - 1.3);
  const z = Math.max(-P + 1.4, agencement.depart.z - 2.8);
  return { x, z };
}

/** La guide (l'artiste) en silhouette découpée, toujours tournée vers le visiteur, avec son ombre au sol. */
function construireGuide(groupe, place, pose, textures) {
  const hauteur = 1.6; // une petite dame d'environ 1,60 m
  const ombreCanvas = document.createElement('canvas');
  ombreCanvas.width = 128;
  ombreCanvas.height = 64;
  const ctx = ombreCanvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 32, 0, 64, 32, 60);
  g.addColorStop(0, 'rgba(20,10,8,0.5)');
  g.addColorStop(1, 'rgba(20,10,8,0)');
  ctx.setTransform(1, 0, 0, 0.5, 0, 16);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const ombreTexture = new CanvasTexture(ombreCanvas);
  textures.push(ombreTexture);
  const ombre = new Mesh(new PlaneGeometry(0.9, 0.45),
    new MeshBasicMaterial({ map: ombreTexture, transparent: true, depthWrite: false }));
  ombre.rotation.x = -Math.PI / 2;
  ombre.position.set(place.x, 0.006, place.z);
  groupe.add(ombre);

  const matiere = new SpriteMaterial({ transparent: true, alphaTest: 0.2, toneMapped: false, opacity: 0 });
  const silhouette = new Sprite(matiere);
  silhouette.center.set(0.5, 0);
  silhouette.position.set(place.x, 0, place.z);
  silhouette.scale.set(hauteur * 0.35, hauteur, 1);
  silhouette.userData.guide = true;
  groupe.add(silhouette);
  new TextureLoader().load(urlSilhouette(pose), (t) => {
    t.colorSpace = SRGBColorSpace;
    textures.push(t);
    matiere.map = t;
    matiere.opacity = 1;
    matiere.needsUpdate = true;
    silhouette.scale.set((hauteur * t.image.width) / t.image.height, hauteur, 1);
    groupe.userData.aRedessiner = true;
  });
  return silhouette;
}

/**
 * Moulures du mur sud du hall, autour de la porte d'entrée : pilastres, panneaux moulurés et frise,
 * en relief léger, de la teinte de la corniche.
 */
function construireMoulures(groupe, m, agencement) {
  const { pilastres, panneaux, frise, hautPilastre } = decorMurSud(agencement);
  const P = agencement.profondeur / 2;
  const geos = new Map();
  // Baguette posée sur le mur sud (face au nord) : centre (x, y), taille (l × h), saillie d.
  const baguette = (x, y, l, h, d) => {
    const cle = `${l.toFixed(3)}|${h.toFixed(3)}|${d}`;
    if (!geos.has(cle)) geos.set(cle, new BoxGeometry(l, h, d));
    const mesh = new Mesh(geos.get(cle), m.corniche);
    mesh.position.set(x, y, P - d / 2);
    groupe.add(mesh);
  };
  const e = 0.035; // largeur d'une moulure
  for (const p of pilastres) baguette(p.x, hautPilastre / 2, p.largeur, hautPilastre, 0.025);
  baguette(0, frise.y, frise.fin - frise.debut, 0.05, 0.018);
  for (const p of panneaux) {
    const h = p.haut - p.bas;
    const yc = (p.haut + p.bas) / 2;
    baguette(p.x, p.haut - e / 2, p.largeur, e, 0.012);
    baguette(p.x, p.bas + e / 2, p.largeur, e, 0.012);
    baguette(p.x - p.largeur / 2 + e / 2, yc, e, h - 2 * e, 0.012);
    baguette(p.x + p.largeur / 2 - e / 2, yc, e, h - 2 * e, 0.012);
  }
}

/**
 * Porte d'entrée du hall : un simple décor (ni passage, ni cible), qui apparaît d'un coup
 * quand l'image arrive. Tant qu'elle n'est pas là, ou si elle n'arrive pas, le mur sud reste nu.
 */
function construirePorteEntree(groupe, agencement, url, textures, anisotropie) {
  let libere = false;
  const chargeur = new TextureLoader();
  const charger = () => chargeur.load(url, (t) => {
    if (libere) { t.dispose(); return; }
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = anisotropie;
    textures.push(t);
    const { porte } = placerPorteEntree(agencement, t.image.width / t.image.height);
    const decor = new Group();
    decor.position.set(porte.x, 0, porte.z);
    decor.rotation.y = porte.rotation;
    // Matière éclairée comme les murs : la porte ne paraît ni plus claire ni plus sombre qu'eux.
    const image = new Mesh(new PlaneGeometry(porte.largeur, porte.hauteur),
      new MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.05 }));
    image.position.y = porte.y;
    image.userData.decor = 'porte-entree';
    decor.add(image);
    groupe.add(decor);
    groupe.userData.aRedessiner = true;
  }, undefined, () => {
    // Pas d'image : le hall reste utilisable, le mur sud reste nu.
    console.warn(`Image de la porte d'entrée indisponible : ${url}`);
  });
  charger();
  return () => { libere = true; };
}

/** Pan de mur bordeaux : derrière l'oeuvre la plus centrale du mur nord ; dans le hall, tout le mur du fond. */
function choisirAccent(agencement) {
  const { largeur } = agencement;
  const auNord = agencement.oeuvres.filter((o) => o.mur === 'nord');
  if (auNord.length) {
    const o = auNord.reduce((a, b) => (Math.abs(b.x) < Math.abs(a.x) ? b : a));
    const demi = Math.min(o.largeur / 2 + 0.9, largeur / 2);
    return [{ mur: 'nord', debut: o.x - demi, fin: o.x + demi }];
  }
  if (!agencement.oeuvres.length) return [{ mur: 'nord', debut: -largeur / 2, fin: largeur / 2 }];
  return [];
}

/**
 * @param {object} agencement résultat de agencerSalle / agencerHall
 * @param {object} options
 * @param {object[]} options.oeuvres oeuvres du catalogue, dans l'ordre de l'agencement
 * @param {{mur:string, centre:number, largeur:number, hauteur:number, libelle:string, cible:string,
 *   surtitre?:string, sousTitre?:string, miseEnAvant?:boolean}[]} options.portes
 * @param {import('./images.js').Images} options.images
 * @param {boolean} [options.reflets] reflets du sol (ordinateur seulement)
 * @param {number|null} [options.guide] numéro de pose (1 à 9) de la guide qui se tient dans la pièce
 * @param {{largeur:number, hauteur:number}|null} [options.sas] arche du hall à raccorder par un sas (salles)
 * @param {string|null} [options.porteEntree] image de la porte d'entrée décorative (hall seulement)
 * L'éclairage est commun à toute la scène (galerie.js), pour que hall et salle se raccordent sans saut de teinte.
 */
export function construireSalle(agencement, {
  oeuvres = [], portes = [], images, maintenant = new Date(), anisotropie = 1, plaque, reflets = false, guide = null,
  sas = null, porteEntree = null,
} = {}) {
  const { largeur, profondeur, hauteur } = agencement;
  const groupe = new Group();
  const m = matieres(hauteur, anisotropie, reflets);
  const textures = [...m.textures];
  const aLiberer = [];

  // Sol : béton ciré, la texture se répète environ tous les 3 m.
  m.beton.repeat.set(largeur / 3, profondeur / 3);
  if (reflets) {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const miroir = new Reflector(new PlaneGeometry(largeur, profondeur), {
      textureWidth: Math.round(window.innerWidth * ratio * 0.6),
      textureHeight: Math.round(window.innerHeight * ratio * 0.6),
      color: 0x7a7670,
    });
    miroir.rotation.x = -Math.PI / 2;
    groupe.add(miroir);
    aLiberer.push(miroir);
  }
  const sol = new Mesh(new PlaneGeometry(largeur, profondeur), m.sol);
  sol.rotation.x = -Math.PI / 2;
  sol.position.y = reflets ? 0.002 : 0;
  sol.userData.sol = true;
  groupe.add(sol);

  const plafond = new Mesh(new PlaneGeometry(largeur, profondeur), m.plafond);
  plafond.rotation.x = Math.PI / 2;
  plafond.position.y = hauteur;
  groupe.add(plafond);

  const accents = choisirAccent(agencement);
  construireMurs(groupe, m, largeur, profondeur, hauteur, portes, accents);
  if (agencement.panCoupe) construirePansCoupes(groupe, m, largeur, profondeur, hauteur, agencement.panCoupe);
  const obstacles = [...(agencement.obstacles ?? [])];
  if (obstacles.length) construireSculpture(groupe, obstacles[0]);

  // La guide accompagne le visiteur dans chaque pièce.
  const ciblesGuide = [];
  if (guide) {
    const place = placeGuide(agencement);
    ciblesGuide.push(construireGuide(groupe, place, guide, textures));
    obstacles.push({ ...place, rayon: 0.3 });
  }

  // Plafond : anneau lumineux dans le hall, rails de spots dans les salles.
  if (agencement.oeuvres.length) construireRails(groupe, m, agencement);
  else construireAnneau(groupe, m, largeur, profondeur, hauteur, textures);

  // Passages : un aperçu éclairé de la salle voisine, une cible cliquable, et le nom peint au-dessus.
  const ciblesPortes = [];
  const apercus = new Map(); // cible de la porte -> décor factice, masqué quand la vraie pièce est là
  const sols = [sol];
  let groupeSas = null;
  const surAccent = (mur, x) => accents.some((a) => a.mur === mur && a.debut <= x && x <= a.fin);
  for (const porte of portes) {
    apercus.set(porte.cible, construireApercu(groupe, m, porte, largeur, profondeur));
    if (sas && porte.mur === 'sud') {
      const s = construireSas(groupe, m, porte, profondeur, sas);
      groupeSas = s.groupe;
      groupeSas.visible = false; // montré seulement quand le hall est construit derrière
      sols.push(s.sol);
    }
    const passage = planSurMur(groupe, new PlaneGeometry(porte.largeur, porte.hauteur), m.cible,
      porte.mur, porte.centre, porte.hauteur / 2, largeur, profondeur, 0);
    passage.userData.porte = porte;
    ciblesPortes.push(passage);

    const texte = textePanneau(porte.libelle, {
      surtitre: porte.surtitre,
      sousTitre: porte.sousTitre,
      miseEnAvant: porte.miseEnAvant,
      clair: surAccent(porte.mur, porte.centre),
      anisotropie,
    });
    textures.push(texte);
    // Le nom grandit avec l'arche (grandes arches du hall), en restant sous la corniche.
    const lp = Math.max(1.9, porte.largeur * 1.35);
    const hp = lp / 3.17;
    const yp = Math.min(porte.hauteur + 0.04 + hp / 2, hauteur - 0.18 - hp / 2);
    const panneau = planSurMur(groupe, new PlaneGeometry(lp, hp),
      new MeshBasicMaterial({ map: texte, transparent: true, depthWrite: false }),
      porte.mur, porte.centre, yp, largeur, profondeur, 0.012);
    panneau.userData.porte = porte;
    ciblesPortes.push(panneau);
  }

  // Oeuvres
  const ciblesOeuvres = [];
  const oeuvresChargees = [];
  for (const place of agencement.oeuvres) {
    const oeuvre = oeuvres[place.index];
    if (!oeuvre) continue;
    const o = construireOeuvre(m, place, oeuvre, maintenant, anisotropie);
    textures.push(o.cartel.material.map);
    groupe.add(o.groupe);
    ciblesOeuvres.push(o.image, o.cartel);
    // La miniature tout de suite ; la bonne taille seulement quand on est dans la salle ou qu'on en approche.
    const etat = { oeuvre, mini: null, grande: null, voulue: false };
    const poser = (t) => {
      if (o.matiereImage.map === t) return;
      const avant = Boolean(o.matiereImage.map);
      o.matiereImage.map = t;
      o.matiereImage.color = new Color(t ? 0xffffff : COULEURS.grisClair);
      if (avant !== Boolean(t)) o.matiereImage.needsUpdate = true;
      groupe.userData.aRedessiner = true;
    };
    etat.poser = poser;
    oeuvresChargees.push(etat);
    images?.chargerMiniature(oeuvre, (t) => {
      etat.mini = t;
      if (!etat.grande) poser(t);
    });
  }

  // Porte d'entrée (hall) : décor du mur sud, chargé sans bloquer l'affichage.
  if (porteEntree) construireMoulures(groupe, m, agencement);
  const arreterPorte = porteEntree ? construirePorteEntree(groupe, agencement, porteEntree, textures, anisotropie) : null;

  // Plaque du hall : le nom de la galerie, peint sur le mur sud, au-dessus de la porte d'entrée.
  // Sans arche au fond (deux salles), elle orne le mur bordeaux face au visiteur.
  if (plaque) {
    const place = placerPorteEntree({ ...agencement, portes }).plaque;
    const texte = textePanneau(plaque, {
      surtitre: 'Galerie', anisotropie, grand: true, filet: true, clair: surAccent(place.mur, 0),
    });
    textures.push(texte);
    planSurMur(groupe, new PlaneGeometry(place.largeur, place.hauteur),
      new MeshBasicMaterial({ map: texte, transparent: true, depthWrite: false }),
      place.mur, place.centre, place.y, largeur, profondeur, 0.012);
  }

  const partagees = new Set(Object.values(m).filter((v) => v?.isMaterial));
  return {
    groupe,
    sol,
    sols,
    portes,
    apercus,
    /** Montre la vraie pièce voisine derrière une porte (ou le décor factice si elle n'est pas construite). */
    /** Textures du décor de la pièce, à envoyer à la carte graphique avant de la montrer. */
    textures,
    /** Adresses des images en bonne taille de la pièce (pour savoir quoi garder en mémoire). */
    adressesGrandes: oeuvresChargees.map((e) => e.oeuvre.images[images?.taille]),
    /**
     * Images en bonne taille : chargées quand on est dans la salle ou qu'on en approche, sinon on revient
     * aux miniatures (les grandes peuvent alors être libérées).
     */
    grandes(voulues) {
      for (const e of oeuvresChargees) {
        if (e.voulue === voulues) continue;
        e.voulue = voulues;
        if (voulues) {
          images?.chargerGrande(e.oeuvre, (t) => {
            if (!e.voulue) return;
            e.grande = t;
            e.poser(t);
          });
        } else {
          e.grande = null;
          e.poser(e.mini);
        }
      }
    },
    /** Reflet du sol (ordinateur) : seulement dans la pièce où l'on est, pour ne pas multiplier les rendus. */
    reflet(actif) {
      for (const miroir of aLiberer) miroir.visible = actif;
      if (reflets) m.sol.opacity = actif ? 0.86 : 1;
      groupe.userData.aRedessiner = true;
    },
    voisine(cible, presente) {
      const apercu = apercus.get(cible);
      if (apercu) apercu.visible = !presente;
      if (groupeSas) groupeSas.visible = presente;
      groupe.userData.aRedessiner = true;
    },
    ciblesOeuvres,
    ciblesPortes,
    ciblesGuide,
    limites: {
      minX: -largeur / 2,
      maxX: largeur / 2,
      minZ: -profondeur / 2,
      maxZ: profondeur / 2,
      panCoupe: agencement.panCoupe ?? 0,
      obstacles,
    },
    liberer() {
      arreterPorte?.();
      for (const objet of aLiberer) objet.dispose?.();
      groupe.traverse((objet) => {
        if (objet.geometry) objet.geometry.dispose();
        if (objet.material && !partagees.has(objet.material)) objet.material.dispose?.();
      });
      for (const t of textures) t.dispose();
      for (const matiere of partagees) matiere.dispose();
    },
  };
}
