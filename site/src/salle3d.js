// Construction 3D d'une salle à partir de son agencement, dans l'esprit des maquettes :
// murs crème éclairés chaud, sol en béton ciré (avec reflets sur ordinateur), passages en arche
// qui laissent deviner la salle voisine, pan de mur bordeaux, oeuvres dans un cadre en bois clair
// avec passe-partout, halos des spots, rails de spots ou anneau lumineux au plafond.
import {
  AmbientLight,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  TorusGeometry,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { estNouvelle } from './catalogue.js';
import { textureBeton, textureHalo, textureLueurAnneau } from './decor3d.js';
import { COULEURS } from './rendu.js';
import { texteCartel, textePanneau } from './textes.js';

const EPAISSEUR_MUR = 0.2;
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
  const d = PROFONDEUR_APERCU;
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
  ajouter(new PlaneGeometry(1.5, 1.7), m.halo, 0, 1.75, fond + 0.005);
  ajouter(new BoxGeometry(0.62, 0.8, 0.03), m.bois, 0, 1.5, fond + 0.02);
  ajouter(new PlaneGeometry(0.56, 0.74), new MeshBasicMaterial({ color: porte.miseEnAvant ? 0x7a2a36 : 0x6f6a63 }), 0, 1.5, fond + 0.036);

  const pose = poseContreMur(porte.mur, porte.centre, largeur, profondeur, 0);
  apercu.position.set(pose.x, 0, pose.z);
  apercu.rotation.y = pose.rotation;
  groupe.add(apercu);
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

/** Pan de mur bordeaux : derrière l'oeuvre la plus centrale du mur nord, ou le passage le plus central du hall. */
function choisirAccent(agencement, portes) {
  const { largeur } = agencement;
  const auNord = agencement.oeuvres.filter((o) => o.mur === 'nord');
  if (auNord.length) {
    const o = auNord.reduce((a, b) => (Math.abs(b.x) < Math.abs(a.x) ? b : a));
    const demi = Math.min(o.largeur / 2 + 0.9, largeur / 2);
    return [{ mur: 'nord', debut: o.x - demi, fin: o.x + demi }];
  }
  const portesNord = portes.filter((p) => p.mur === 'nord');
  if (!agencement.oeuvres.length && portesNord.length) {
    const p = portesNord.reduce((a, b) => (Math.abs(b.centre) < Math.abs(a.centre) ? b : a));
    const demi = Math.min(p.largeur / 2 + 1.1, largeur / 2);
    return [{ mur: 'nord', debut: p.centre - demi, fin: p.centre + demi }];
  }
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
 */
export function construireSalle(agencement, {
  oeuvres = [], portes = [], images, maintenant = new Date(), anisotropie = 1, plaque, reflets = false,
} = {}) {
  const { largeur, profondeur, hauteur } = agencement;
  const groupe = new Group();
  const m = matieres(hauteur, anisotropie, reflets);
  const textures = [...m.textures];
  const aLiberer = [];

  // Lumière chaude et douce, venue d'en haut.
  groupe.add(new HemisphereLight(0xfff3e2, 0x5a524b, 2.1));
  groupe.add(new AmbientLight(0xfff1e0, 0.45));
  const lumiere = new DirectionalLight(0xfff0dc, 0.9);
  lumiere.position.set(largeur * 0.15, hauteur * 3, profondeur * 0.25);
  groupe.add(lumiere);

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

  const accents = choisirAccent(agencement, portes);
  construireMurs(groupe, m, largeur, profondeur, hauteur, portes, accents);

  // Plafond : anneau lumineux dans le hall, rails de spots dans les salles.
  if (agencement.oeuvres.length) construireRails(groupe, m, agencement);
  else construireAnneau(groupe, m, largeur, profondeur, hauteur, textures);

  // Passages : un aperçu éclairé de la salle voisine, une cible cliquable, et le nom peint au-dessus.
  const ciblesPortes = [];
  const surAccent = (mur, x) => accents.some((a) => a.mur === mur && a.debut <= x && x <= a.fin);
  for (const porte of portes) {
    construireApercu(groupe, m, porte, largeur, profondeur);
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
    const panneau = planSurMur(groupe, new PlaneGeometry(1.9, 0.6),
      new MeshBasicMaterial({ map: texte, transparent: true, depthWrite: false }),
      porte.mur, porte.centre, porte.hauteur + 0.31, largeur, profondeur, 0.012);
    panneau.userData.porte = porte;
    ciblesPortes.push(panneau);
  }

  // Oeuvres
  const ciblesOeuvres = [];
  for (const place of agencement.oeuvres) {
    const oeuvre = oeuvres[place.index];
    if (!oeuvre) continue;
    const o = construireOeuvre(m, place, oeuvre, maintenant, anisotropie);
    textures.push(o.cartel.material.map);
    groupe.add(o.groupe);
    ciblesOeuvres.push(o.image, o.cartel);
    images?.charger(oeuvre, (t) => {
      o.matiereImage.map = t;
      o.matiereImage.color = new Color(0xffffff);
      o.matiereImage.needsUpdate = true;
      groupe.userData.aRedessiner = true;
    });
  }

  // Plaque au mur sud (hall) : le nom de la galerie, peint sur le mur.
  if (plaque) {
    const texte = textePanneau(plaque, { surtitre: 'Galerie', anisotropie, grand: true });
    textures.push(texte);
    planSurMur(groupe, new PlaneGeometry(2.6, 0.82),
      new MeshBasicMaterial({ map: texte, transparent: true, depthWrite: false }),
      'sud', 0, 2.15, largeur, profondeur, 0.012);
  }

  const partagees = new Set(Object.values(m).filter((v) => v?.isMaterial));
  return {
    groupe,
    sol,
    portes,
    ciblesOeuvres,
    ciblesPortes,
    limites: { minX: -largeur / 2, maxX: largeur / 2, minZ: -profondeur / 2, maxZ: profondeur / 2 },
    liberer() {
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
