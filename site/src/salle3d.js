// Construction 3D d'une salle à partir de son agencement : murs (avec portes), sol, plafond,
// éclairage doux, oeuvres dans un cadre fin et cartels.
import {
  BoxGeometry,
  Color,
  DoubleSide,
  Group,
  HemisphereLight,
  AmbientLight,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
} from 'three';
import { estNouvelle } from './catalogue.js';
import { COULEURS } from './rendu.js';
import { texteCartel, textePanneau } from './textes.js';

const EPAISSEUR_MUR = 0.2;

const matieres = () => ({
  mur: new MeshLambertMaterial({ color: COULEURS.creme }),
  sol: new MeshLambertMaterial({ color: 0xc9c2b6 }),
  plafond: new MeshLambertMaterial({ color: 0xfaf8f4 }),
  plinthe: new MeshLambertMaterial({ color: COULEURS.anthracite }),
  cadre: new MeshLambertMaterial({ color: COULEURS.anthracite }),
  lumiere: new MeshBasicMaterial({ color: 0xffffff }),
  passage: new MeshBasicMaterial({ color: 0x1e1f22, side: DoubleSide }),
});

/**
 * Murs et ouvertures. Chaque mur est décrit par son axe : nord/sud le long de x, est/ouest le long de z.
 * Une ouverture : { mur, centre (coordonnée le long du mur), largeur, hauteur }.
 */
function construireMurs(groupe, m, largeur, profondeur, hauteur, ouvertures) {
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

  for (const mur of murs) {
    // Les murs est/ouest s'arrêtent aux murs nord/sud ; nord/sud débordent pour fermer les angles.
    const ext = mur.axe === 'x' ? mur.long / 2 + EPAISSEUR_MUR : mur.long / 2;
    const trous = ouvertures.filter((o) => o.mur === mur.nom).sort((a, b) => a.centre - b.centre);
    let curseur = -ext;
    for (const t of trous) {
      bloc(mur, curseur, t.centre - t.largeur / 2, 0, hauteur, m.mur);
      bloc(mur, t.centre - t.largeur / 2, t.centre + t.largeur / 2, t.hauteur, hauteur, m.mur); // linteau
      // Chambranle anthracite autour de l'ouverture
      bloc(mur, t.centre - t.largeur / 2 - 0.08, t.centre - t.largeur / 2, 0, t.hauteur + 0.08, m.cadre, EPAISSEUR_MUR + 0.04);
      bloc(mur, t.centre + t.largeur / 2, t.centre + t.largeur / 2 + 0.08, 0, t.hauteur + 0.08, m.cadre, EPAISSEUR_MUR + 0.04);
      bloc(mur, t.centre - t.largeur / 2, t.centre + t.largeur / 2, t.hauteur, t.hauteur + 0.08, m.cadre, EPAISSEUR_MUR + 0.04);
      curseur = t.centre + t.largeur / 2;
    }
    bloc(mur, curseur, ext, 0, hauteur, m.mur);
    // Plinthe
    const plinthes = [];
    let debut = -mur.long / 2;
    for (const t of trous) {
      plinthes.push([debut, t.centre - t.largeur / 2 - 0.08]);
      debut = t.centre + t.largeur / 2 + 0.08;
    }
    plinthes.push([debut, mur.long / 2]);
    for (const [a, b] of plinthes) bloc(mur, a, b, 0, 0.07, m.plinthe, 0.015, EPAISSEUR_MUR / 2 + 0.01);
  }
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

function construireOeuvre(m, place, oeuvre, maintenant, anisotropie) {
  const groupe = new Group();
  groupe.position.set(place.x, place.y, place.z);
  groupe.rotation.y = place.rotation;

  const cadre = new Mesh(new BoxGeometry(place.largeur + 0.06, place.hauteur + 0.06, 0.03), m.cadre);
  cadre.position.z = 0.015;
  groupe.add(cadre);

  const matiereImage = new MeshBasicMaterial({ color: COULEURS.grisClair });
  const image = new Mesh(new PlaneGeometry(place.largeur, place.hauteur), matiereImage);
  image.position.z = 0.032;
  image.userData.oeuvre = oeuvre;
  groupe.add(image);

  const cartel = new Mesh(
    new PlaneGeometry(0.25, 0.1),
    new MeshBasicMaterial({ map: texteCartel(oeuvre.titre, estNouvelle(oeuvre.ajoutee_le, maintenant), anisotropie) }),
  );
  cartel.position.set(place.largeur / 2 + 0.22, 1.25 - place.y, 0.01);
  cartel.userData.oeuvre = oeuvre;
  groupe.add(cartel);

  return { groupe, image, cartel, matiereImage };
}

/**
 * @param {object} agencement résultat de agencerSalle / agencerHall
 * @param {object} options
 * @param {object[]} options.oeuvres oeuvres du catalogue, dans l'ordre de l'agencement
 * @param {{mur:string, centre:number, largeur:number, hauteur:number, libelle:string, cible:string, miseEnAvant?:boolean}[]} options.portes
 * @param {import('./images.js').Images} options.images
 */
export function construireSalle(agencement, { oeuvres = [], portes = [], images, maintenant = new Date(), anisotropie = 1, plaque } = {}) {
  const { largeur, profondeur, hauteur } = agencement;
  const groupe = new Group();
  const m = matieres();
  const textures = [];

  // Lumière douce : ciel crème, reflet du sol, une lumière directionnelle légère pour modeler les murs.
  groupe.add(new HemisphereLight(0xffffff, 0xd8d2c8, 2.3));
  groupe.add(new AmbientLight(COULEURS.creme, 0.7));
  const lumiere = new DirectionalLight(0xffffff, 0.6);
  lumiere.position.set(largeur * 0.2, hauteur * 3, profondeur * 0.3);
  groupe.add(lumiere);

  const sol = new Mesh(new PlaneGeometry(largeur, profondeur), m.sol);
  sol.rotation.x = -Math.PI / 2;
  sol.userData.sol = true;
  groupe.add(sol);

  const plafond = new Mesh(new PlaneGeometry(largeur, profondeur), m.plafond);
  plafond.rotation.x = Math.PI / 2;
  plafond.position.y = hauteur;
  groupe.add(plafond);

  // Pavés lumineux au plafond, tous les 4 m environ.
  const nx = Math.max(1, Math.round(largeur / 4));
  const nz = Math.max(1, Math.round(profondeur / 4));
  const geoPave = new PlaneGeometry(0.9, 0.9);
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < nz; j += 1) {
      const pave = new Mesh(geoPave, m.lumiere);
      pave.rotation.x = Math.PI / 2;
      pave.position.set(-largeur / 2 + (i + 0.5) * (largeur / nx), hauteur - 0.01, -profondeur / 2 + (j + 0.5) * (profondeur / nz));
      groupe.add(pave);
    }
  }

  construireMurs(groupe, m, largeur, profondeur, hauteur, portes);

  // Portes : un passage sombre (cliquable) et un panneau avec le nom de la destination.
  const ciblesPortes = [];
  for (const porte of portes) {
    const pose = poseContreMur(porte.mur, porte.centre, largeur, profondeur, -EPAISSEUR_MUR / 2);
    const passage = new Mesh(new PlaneGeometry(porte.largeur, porte.hauteur), m.passage);
    passage.position.set(pose.x, porte.hauteur / 2, pose.z);
    passage.rotation.y = pose.rotation;
    passage.userData.porte = porte;
    groupe.add(passage);
    ciblesPortes.push(passage);

    const texte = textePanneau(porte.libelle, { miseEnAvant: porte.miseEnAvant, anisotropie });
    textures.push(texte);
    const poseP = poseContreMur(porte.mur, porte.centre, largeur, profondeur, 0.02);
    const panneau = new Mesh(new PlaneGeometry(1.6, 0.4), new MeshBasicMaterial({ map: texte }));
    panneau.position.set(poseP.x, porte.hauteur + 0.38, poseP.z);
    panneau.rotation.y = poseP.rotation;
    panneau.userData.porte = porte;
    groupe.add(panneau);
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

  // Plaque au mur sud (hall) : le nom de la galerie.
  if (plaque) {
    const texte = textePanneau(plaque, { anisotropie });
    textures.push(texte);
    const pose = poseContreMur('sud', 0, largeur, profondeur, 0.02);
    const panneau = new Mesh(new PlaneGeometry(2.8, 0.7), new MeshBasicMaterial({ map: texte }));
    panneau.position.set(pose.x, 2.2, pose.z);
    panneau.rotation.y = pose.rotation;
    groupe.add(panneau);
  }

  return {
    groupe,
    sol,
    portes,
    ciblesOeuvres,
    ciblesPortes,
    limites: { minX: -largeur / 2, maxX: largeur / 2, minZ: -profondeur / 2, maxZ: profondeur / 2 },
    liberer() {
      groupe.traverse((objet) => {
        if (objet.geometry) objet.geometry.dispose();
        if (objet.material && objet.material !== m.mur) objet.material.dispose?.();
      });
      for (const t of textures) t.dispose();
      for (const matiere of Object.values(m)) matiere.dispose();
    },
  };
}
