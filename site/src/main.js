import './styles.css';
import { chargerCatalogue } from './catalogue.js';

const canvas = document.getElementById('scene');
const etat = document.getElementById('etat');
const nomSalle = document.getElementById('nom-salle');
const aide = document.getElementById('aide');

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
  const [catalogue, { Galerie }, { agencerSalle }, { construireSalle }, { Controles }, { montrerAide }] = await Promise.all([
    chargerCatalogue(window.location.search),
    import('./galerie.js'),
    import('./agencement.js'),
    import('./salle3d.js'),
    import('./controles.js'),
    import('./aide.js'),
  ]);

  const galerie = new Galerie(canvas);
  const salles = catalogue.salles;

  function ouvrirSalle(index) {
    const salle = salles[index];
    const agencement = agencerSalle(salle.oeuvres);
    // On libère les images de la salle quittée avant de charger celles de la nouvelle.
    galerie.images.liberer();
    // En attendant le hall, la porte mène à la salle suivante.
    const suivante = (index + 1) % salles.length;
    const construite = construireSalle(agencement, {
      oeuvres: salle.oeuvres,
      portes: [{ ...agencement.porte, libelle: salles[suivante].nom, cible: suivante }],
      images: galerie.images,
      anisotropie: galerie.anisotropie,
    });
    galerie.afficher(construite, agencement.depart);
    controles?.synchroniser();
    nomSalle.textContent = salle.nom;
  }

  let controles = null;
  const masquerAide = montrerAide(aide, galerie.mobile);
  controles = new Controles(galerie, {
    surPorte: (porte) => ouvrirSalle(porte.cible),
    surPremierMouvement: masquerAide,
  });
  ouvrirSalle(0);
  etat.hidden = true;
  canvas.focus({ preventScroll: true });
}

demarrer().catch((erreur) => {
  console.error(erreur);
  afficherErreur('La galerie n’a pas pu s’ouvrir. Recharge la page pour réessayer.');
});
