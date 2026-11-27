import './styles.css';
import { chargerCatalogue } from './catalogue.js';

// iOS ignore user-scalable=no : on bloque aussi le pincement et le double-toucher.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => { if (e.target !== document.getElementById('scene')) e.preventDefault(); });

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
  const [catalogue, { Galerie }, { agencerSalle }, { construireSalle }, { Controles }, { montrerAide }, { creerJoystick }, { VueOeuvre }] = await Promise.all([
    chargerCatalogue(window.location.search),
    import('./galerie.js'),
    import('./agencement.js'),
    import('./salle3d.js'),
    import('./controles.js'),
    import('./aide.js'),
    import('./joystick.js'),
    import('./vue-oeuvre.js'),
  ]);

  const galerie = new Galerie(canvas);
  const salles = catalogue.salles;

  let salleCourante = null;

  function ouvrirSalle(index) {
    const salle = salles[index];
    salleCourante = salle;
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
  // Vue en grand : les contrôles 3D sont en pause pendant qu'elle est ouverte.
  const vue = new VueOeuvre({
    taille: galerie.mobile ? 'moyen' : 'grand',
    surOuverture: () => controles.suspendre(),
    surFermeture: () => controles.reprendre(),
  });
  controles = new Controles(galerie, {
    surOeuvre: (oeuvre) => vue.ouvrir(salleCourante.oeuvres, oeuvre),
    surPorte: (porte) => ouvrirSalle(porte.cible),
    surPremierMouvement: masquerAide,
  });
  // Joystick sur les écrans tactiles ; il apparaît aussi au premier toucher sur un écran hybride.
  let joystick = galerie.mobile ? creerJoystick(document.body, controles) : null;
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && !joystick) joystick = creerJoystick(document.body, controles);
  });
  ouvrirSalle(0);
  etat.hidden = true;
  canvas.focus({ preventScroll: true });
}

demarrer().catch((erreur) => {
  console.error(erreur);
  afficherErreur('La galerie n’a pas pu s’ouvrir. Recharge la page pour réessayer.');
});
