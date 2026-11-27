import './styles.css';
import { chargerCatalogue } from './catalogue.js';

// iOS ignore user-scalable=no : on bloque aussi le pincement et le double-toucher.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => { if (e.target !== document.getElementById('scene')) e.preventDefault(); });

const canvas = document.getElementById('scene');
const etat = document.getElementById('etat');
const nomSalle = document.getElementById('nom-salle');
const aide = document.getElementById('aide');
const fondu = document.getElementById('fondu');

const DUREE_FONDU = 260; // ms
const DISTANCE_PRECHARGEMENT = 3; // m : on précharge une salle quand on approche de sa porte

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

const attendre = (ms) => new Promise((resoudre) => { setTimeout(resoudre, ms); });

async function demarrer() {
  if (!webglDisponible()) {
    afficherErreur('Ton navigateur ne sait pas afficher la galerie en 3D.');
    return;
  }
  // Three.js et le catalogue se chargent en même temps.
  const [
    catalogue, { Galerie }, agencement, { construireSalle }, { Controles }, { montrerAide }, { creerJoystick },
    { VueOeuvre }, navigation,
  ] = await Promise.all([
    chargerCatalogue(window.location.search),
    import('./galerie.js'),
    import('./agencement.js'),
    import('./salle3d.js'),
    import('./controles.js'),
    import('./aide.js'),
    import('./joystick.js'),
    import('./vue-oeuvre.js'),
    import('./navigation.js'),
  ]);
  const { agencerSalle, agencerHall, departDevant } = agencement;
  const { adressePour, distancePorte, salleDepuisAdresse, salleLaPlusRecente } = navigation;

  const galerie = new Galerie(canvas);
  const salles = catalogue.salles;
  const plusRecente = salleLaPlusRecente(salles);
  const taille = galerie.mobile ? 'moyen' : 'grand';

  // Où l'on est : -1 = hall, sinon index de la salle.
  let ici = null;
  let plan = null; // agencement de la pièce courante
  let prechargees = new Set();
  let enTransition = false;

  /** Construit une pièce ; depuis = index de la salle quittée (pour revenir devant sa porte dans le hall). */
  function construire(index, depuis) {
    if (index < 0) {
      const hall = agencerHall(salles.length);
      const portes = hall.portes.map((p) => ({
        ...p,
        libelle: salles[p.index].nom,
        cible: p.index,
        miseEnAvant: p.index === plusRecente,
      }));
      // Dans le hall, aucune image d'oeuvre n'est chargée.
      galerie.images.liberer();
      const construite = construireSalle(hall, { portes, plaque: 'Briauthé', anisotropie: galerie.anisotropie });
      const porteQuittee = portes.find((p) => p.cible === depuis);
      const depart = porteQuittee ? departDevant(porteQuittee, hall.largeur, hall.profondeur) : hall.depart;
      return { construite, depart, plan: hall, nom: '' };
    }
    const salle = salles[index];
    const a = agencerSalle(salle.oeuvres);
    // On ne garde que les images de cette salle (déjà préchargées si on vient du hall).
    galerie.images.liberer(new Set(salle.oeuvres.flatMap((o) => [o.images.mini, o.images[taille]])));
    const construite = construireSalle(a, {
      oeuvres: salle.oeuvres,
      portes: [{ ...a.porte, libelle: 'Hall', cible: -1 }],
      images: galerie.images,
      anisotropie: galerie.anisotropie,
    });
    return { construite, depart: a.depart, plan: a, nom: salle.nom };
  }

  function entrer(index, { depuis = null, adresse = true } = {}) {
    const piece = construire(index, depuis);
    galerie.afficher(piece.construite, piece.depart);
    controles.synchroniser();
    ici = index;
    plan = piece.plan;
    prechargees = new Set();
    nomSalle.textContent = piece.nom;
    document.title = piece.nom ? `${piece.nom} · Briauthé` : 'Briauthé';
    if (adresse) {
      const cible = adressePour(index < 0 ? null : salles[index]);
      if (window.location.hash !== cible && !(cible === '#' && !window.location.hash)) {
        window.history.pushState(null, '', cible === '#' ? window.location.pathname + window.location.search : cible);
      }
    }
  }

  /** Changement de pièce avec un court fondu au noir. */
  async function allerA(index, options) {
    if (enTransition || index === ici) return;
    enTransition = true;
    controles.suspendre();
    fondu.classList.add('visible');
    await attendre(DUREE_FONDU);
    entrer(index, { depuis: ici, ...options });
    // Une image pour que la nouvelle pièce soit dessinée sous le voile.
    await new Promise((resoudre) => { requestAnimationFrame(() => requestAnimationFrame(resoudre)); });
    fondu.classList.remove('visible');
    controles.reprendre();
    enTransition = false;
  }

  let controles = null;
  const masquerAide = montrerAide(aide, galerie.mobile);
  // Vue en grand : les contrôles 3D sont en pause pendant qu'elle est ouverte.
  const vue = new VueOeuvre({
    taille,
    surOuverture: () => controles.suspendre(),
    surFermeture: () => controles.reprendre(),
  });
  controles = new Controles(galerie, {
    surOeuvre: (oeuvre) => { if (ici >= 0) vue.ouvrir(salles[ici].oeuvres, oeuvre); },
    surPorte: (porte) => allerA(porte.cible),
    surPremierMouvement: masquerAide,
  });

  // Préchargement : dans le hall, les miniatures d'une salle se chargent quand on approche de sa porte.
  galerie.chaqueImage(() => {
    if (ici !== -1 || !plan) return false;
    for (const porte of plan.portes) {
      if (prechargees.has(porte.index)) continue;
      if (distancePorte(galerie.camera.position, porte, plan.largeur, plan.profondeur) < DISTANCE_PRECHARGEMENT) {
        prechargees.add(porte.index);
        galerie.images.precharger(salles[porte.index].oeuvres);
      }
    }
    return false;
  });

  // Bouton « précédent » du navigateur, ou lien modifié à la main.
  window.addEventListener('popstate', () => allerA(salleDepuisAdresse(window.location.hash, salles), { adresse: false }));
  window.addEventListener('hashchange', () => allerA(salleDepuisAdresse(window.location.hash, salles), { adresse: false }));

  // Joystick sur les écrans tactiles ; il apparaît aussi au premier toucher sur un écran hybride.
  let joystick = galerie.mobile ? creerJoystick(document.body, controles) : null;
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && !joystick) joystick = creerJoystick(document.body, controles);
  });

  // Un lien partagé (#salle=...) ouvre directement la bonne salle ; sinon on arrive dans le hall.
  entrer(salleDepuisAdresse(window.location.hash, salles), { adresse: false });
  etat.hidden = true;
  canvas.focus({ preventScroll: true });
}

demarrer().catch((erreur) => {
  console.error(erreur);
  afficherErreur('La galerie n’a pas pu s’ouvrir. Recharge la page pour réessayer.');
});
