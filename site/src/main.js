import './styles.css';
import { chargerCatalogue } from './catalogue.js';

const canvas = document.getElementById('scene');
const etat = document.getElementById('etat');
const nomSalle = document.getElementById('nom-salle');

function webglDisponible() {
  try {
    const essai = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (essai.getContext('webgl2') || essai.getContext('webgl')));
  } catch {
    return false;
  }
}

function afficherErreur(message) {
  document.body.classList.add('sans-webgl');
  etat.textContent = message;
  etat.hidden = false;
}

async function demarrer() {
  if (!webglDisponible()) {
    afficherErreur('Ton navigateur ne sait pas afficher la galerie en 3D.');
    return;
  }
  // Three.js et le catalogue se chargent en même temps.
  const [catalogue, { Galerie }, { agencerSalle }, { construireSalle }] = await Promise.all([
    chargerCatalogue(window.location.search),
    import('./galerie.js'),
    import('./agencement.js'),
    import('./salle3d.js'),
  ]);

  const galerie = new Galerie(canvas);
  const salle = catalogue.salles[0];
  const agencement = agencerSalle(salle.oeuvres);
  const construite = construireSalle(agencement, {
    oeuvres: salle.oeuvres,
    portes: [{ ...agencement.porte, libelle: 'Hall', cible: 'hall' }],
    images: galerie.images,
    anisotropie: galerie.anisotropie,
  });
  galerie.afficher(construite, agencement.depart);
  nomSalle.textContent = salle.nom;
  etat.hidden = true;
}

demarrer().catch((erreur) => {
  console.error(erreur);
  afficherErreur('La galerie n’a pas pu s’ouvrir. Recharge la page pour réessayer.');
});
