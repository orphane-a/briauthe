import './styles.css';
import { chargerCatalogue } from './catalogue.js';
import { Progression, pourcentage } from './chargement.js';
import { estMobile } from './rendu.js';
import { VueAPlat } from './vue-a-plat.js';
import { VueOeuvre } from './vue-oeuvre.js';

// iOS ignore user-scalable=no : on bloque aussi le pincement et le double-toucher.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => { if (e.target !== document.getElementById('scene')) e.preventDefault(); });

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const etat = $('etat');
const nomSalle = $('nom-salle');
const surtitreSalle = $('surtitre-salle');
const boutonHall = $('retour-hall');
const aide = $('aide');
const fondu = $('fondu');
const accueil = $('accueil');
const boutonEntrer = $('entrer');
const boutonListe = $('voir-liste');
const boutonListe3D = $('liste-3d');
const zoneProgression = $('progression');
const barre = $('barre');
const texteProgression = $('progression-texte');

const DUREE_FONDU = 260; // ms
const DISTANCE_PRECHARGEMENT = 3; // m : on précharge une salle quand on approche de sa porte
const taille = estMobile() ? 'moyen' : 'grand';

function webglDisponible() {
  try {
    const essai = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (essai.getContext('webgl2') || essai.getContext('webgl')));
  } catch {
    return false;
  }
}

const attendre = (ms) => new Promise((resoudre) => { setTimeout(resoudre, ms); });

const nombreOeuvres = (n) => (n > 1 ? `${n} oeuvres` : `${n} oeuvre`);

/** La police des titres doit être prête avant de peindre les noms sur les murs (2 s au plus). */
function policesPretes() {
  if (!document.fonts?.load) return Promise.resolve();
  return Promise.race([
    document.fonts.load('600 64px "Cormorant Garamond"').catch(() => {}),
    attendre(2000),
  ]);
}

/** accueil | 3d | liste : pilote aussi l'affichage (body[data-mode]). */
let mode = 'accueil';
function changerMode(nouveau) {
  mode = nouveau;
  document.body.dataset.mode = nouveau;
}

// ---------- Progression réelle du chargement ----------
const progression = new Progression((fraction) => {
  barre.style.transform = `scaleX(${fraction})`;
  zoneProgression.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
  texteProgression.textContent = `Préparation de la galerie… ${pourcentage(fraction)}`;
});

const catalogueP = progression.suivre(chargerCatalogue(window.location.search), 1);
const webgl = webglDisponible();

// ---------- Vue en grand et vue à plat (sans Three.js) ----------
/** La visite 3D, une fois lancée : { suspendre, reprendre, allerAdresse }. */
let visite = null;
const vue = new VueOeuvre({
  taille,
  surOuverture: () => { if (mode === '3d') visite?.suspendre(); },
  surFermeture: () => { if (mode === '3d') visite?.reprendre(); },
});
const liste = new VueAPlat({ vue, avec3D: webgl, surVisite3D: () => entrer3D() });

const salleDeLAdresse = () => new URLSearchParams(window.location.hash.replace(/^#/, '')).get('salle');

async function ouvrirListe(message = '') {
  let catalogue;
  try {
    catalogue = await catalogueP;
  } catch (erreur) {
    console.error(erreur);
    etat.textContent = 'Les oeuvres n’ont pas pu être chargées. Recharge la page pour réessayer.';
    etat.hidden = false;
    return;
  }
  if (mode === '3d') visite?.suspendre();
  changerMode('liste');
  accueil.hidden = true;
  liste.afficher(catalogue, { message, salleId: salleDeLAdresse() });
}

// ---------- Visite en 3D ----------
/** Charge Three.js, le catalogue et les images de la première pièce ; renvoie de quoi lancer la visite. */
async function preparer3D() {
  const [
    catalogue, { Galerie }, agencement, { construireSalle }, { Controles }, { montrerAide }, { creerJoystick }, navigation,
    { Guide }, { Plan }, { poseDeLaPiece },
  ] = await Promise.all([
    catalogueP,
    progression.suivre(import('./galerie.js'), 4), // Three.js : le plus gros morceau
    progression.suivre(import('./agencement.js')),
    progression.suivre(import('./salle3d.js')),
    progression.suivre(import('./controles.js')),
    import('./aide.js'),
    import('./joystick.js'),
    import('./navigation.js'),
    import('./guide.js'),
    import('./plan.js'),
    import('./personnage.js'),
    policesPretes(),
  ]);
  const { agencerSalle, agencerHall, departDevant } = agencement;
  const { adressePour, distancePorte, salleDepuisAdresse, salleLaPlusRecente } = navigation;

  const galerie = new Galerie(canvas);
  // En développement seulement : accès depuis la console pour vérifier mémoire et réglages.
  if (import.meta.env.DEV) window.briautheDev = { galerie };
  const salles = catalogue.salles;
  const plusRecente = salleLaPlusRecente(salles);

  // Lien partagé vers une salle : ses miniatures comptent dans la barre, pour arriver devant des murs remplis.
  const premiere = salleDepuisAdresse(window.location.hash, salles);
  if (premiere >= 0) {
    await Promise.allSettled(salles[premiere].oeuvres.map((o) => progression.suivre(galerie.images.texture(o.images.mini), 0.25)));
  }

  function lancer() {
    // Où l'on est : -1 = hall, sinon index de la salle.
    let ici = null;
    let plan = null; // agencement de la pièce courante
    let prechargees = new Set();
    let enTransition = false;
    let controles = null;
    // La guide accompagne la visite ; le plan du hall s'affiche sur ordinateur.
    const guide = new Guide(document.body, { mobile: galerie.mobile });
    const carte = new Plan(document.body);

    /** Construit une pièce ; depuis = index de la salle quittée (pour revenir devant sa porte dans le hall). */
    function construire(index, depuis) {
      if (index < 0) {
        const hall = agencerHall(salles.length);
        const portes = hall.portes.map((p) => ({
          ...p,
          libelle: salles[p.index].nom,
          surtitre: `Salle ${String(p.index + 1).padStart(2, '0')}`,
          sousTitre: nombreOeuvres(salles[p.index].oeuvres.length),
          cible: p.index,
          miseEnAvant: p.index === plusRecente,
        }));
        // Dans le hall, aucune image d'oeuvre n'est chargée.
        galerie.images.liberer();
        const construite = construireSalle(hall, {
          portes, plaque: 'Briauthé', anisotropie: galerie.anisotropie, reflets: !galerie.mobile,
          // Décor seulement : ni passage, ni cible. L'empreinte (md5 du fichier) force le rechargement
          // quand l'image change, car le serveur garde les images 30 jours en cache sous le même nom.
          porteEntree: '/decor/porte-entree.webp?v=e5ee0e91',
          guide: poseDeLaPiece(-1, salles), // l'artiste accueille le visiteur, les mains ouvertes
        });
        const porteQuittee = portes.find((p) => p.cible === depuis);
        const depart = porteQuittee ? departDevant(porteQuittee, hall.largeur, hall.profondeur) : hall.depart;
        return { construite, depart, plan: hall, nom: 'Hall', surtitre: '' };
      }
      const salle = salles[index];
      const a = agencerSalle(salle.oeuvres);
      // On ne garde que les images de cette salle (déjà préchargées si on vient du hall).
      galerie.images.liberer(new Set(salle.oeuvres.flatMap((o) => [o.images.mini, o.images[taille]])));
      const construite = construireSalle(a, {
        oeuvres: salle.oeuvres,
        portes: [{ ...a.porte, libelle: 'Hall', surtitre: 'Retour au', cible: -1 }],
        images: galerie.images,
        anisotropie: galerie.anisotropie,
        reflets: !galerie.mobile,
        guide: poseDeLaPiece(index, salles), // elle attend le visiteur, avec ses pinceaux
      });
      return {
        construite, depart: a.depart, plan: a, nom: salle.nom, surtitre: `Salle ${index + 1} sur ${salles.length}`,
      };
    }

    function entrer(index, { depuis = null, adresse = true } = {}) {
      const piece = construire(index, depuis);
      galerie.afficher(piece.construite, piece.depart);
      controles.synchroniser();
      ici = index;
      plan = piece.plan;
      prechargees = new Set();
      nomSalle.textContent = piece.nom;
      surtitreSalle.textContent = piece.surtitre;
      document.body.dataset.piece = index < 0 ? 'hall' : 'salle';
      if (index < 0) {
        carte.afficher(piece.plan, salles, plusRecente);
        guide.arriver({
          piece: 'hall', pose: poseDeLaPiece(-1, salles), demo: catalogue.demo, retour: depuis !== null, nouveautes: salles[plusRecente]?.nom,
        });
      } else {
        carte.masquer();
        guide.arriver({
          piece: 'salle', pose: poseDeLaPiece(index, salles), nom: piece.nom, nombreOeuvres: salles[index].oeuvres.length,
          presentation: salles[index].presentation,
        });
      }
      document.title = index >= 0 ? `${piece.nom} · Briauthé` : 'Briauthé';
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
      if (mode === '3d' && !vue.ouverte) controles.reprendre();
      enTransition = false;
    }

    const masquerAide = montrerAide(aide, galerie.mobile);
    controles = new Controles(galerie, {
      surOeuvre: (oeuvre) => { if (ici >= 0) vue.ouvrir(salles[ici].oeuvres, oeuvre, { salle: salles[ici].nom }); },
      surPorte: (porte) => allerA(porte.cible),
      surGuide: () => guide.conseil(),
      surPremierMouvement: masquerAide,
    });

    // Préchargement : dans le hall, les miniatures d'une salle se chargent quand on approche de sa porte.
    galerie.chaqueImage(() => {
      if (ici !== -1 || !plan) return false;
      carte.suivre(galerie.camera.position.x, galerie.camera.position.z, galerie.camera.rotation.y);
      for (const porte of plan.portes) {
        if (prechargees.has(porte.index)) continue;
        if (distancePorte(galerie.camera.position, porte, plan.largeur, plan.profondeur) < DISTANCE_PRECHARGEMENT) {
          prechargees.add(porte.index);
          galerie.images.precharger(salles[porte.index].oeuvres);
        }
      }
      return false;
    });

    // Joystick sur les écrans tactiles ; il apparaît aussi au premier toucher sur un écran hybride.
    let joystick = galerie.mobile ? creerJoystick(document.body, controles) : null;
    window.addEventListener('pointerdown', (e) => {
      if (mode === '3d' && e.pointerType === 'touch' && !joystick) joystick = creerJoystick(document.body, controles);
    });

    boutonHall.addEventListener('click', () => allerA(-1));

    // Un lien partagé (#salle=...) ouvre directement la bonne salle ; sinon on arrive dans le hall.
    entrer(salleDepuisAdresse(window.location.hash, salles), { adresse: false });

    return {
      suspendre: () => controles.suspendre(),
      reprendre: () => {
        controles.reprendre();
        canvas.focus({ preventScroll: true });
      },
      allerAdresse: () => allerA(salleDepuisAdresse(window.location.hash, salles), { adresse: false }),
    };
  }

  return { lancer };
}

let pret3D = null;
function lancerPreparation() {
  if (webgl && !pret3D) {
    pret3D = preparer3D();
    pret3D.catch((erreur) => console.error(erreur));
  }
  return pret3D;
}

async function entrer3D() {
  if (!webgl) {
    ouvrirListe('Ton navigateur ne sait pas afficher la galerie en 3D : voici les oeuvres en liste.');
    return;
  }
  liste.masquer();
  if (visite) {
    // Retour depuis la liste : on reprend là où on était.
    changerMode('3d');
    visite.reprendre();
    return;
  }
  // Écran de chargement : la barre remplace le bouton jusqu'à ce que tout soit prêt.
  changerMode('accueil');
  accueil.hidden = false;
  accueil.classList.add('en-chargement');
  zoneProgression.hidden = false;
  try {
    const preparee = await lancerPreparation();
    changerMode('3d');
    visite = preparee.lancer();
    accueil.classList.add('disparait');
    canvas.focus({ preventScroll: true });
    await attendre(400);
    accueil.hidden = true;
    accueil.classList.remove('disparait', 'en-chargement');
  } catch (erreur) {
    console.error(erreur);
    changerMode('accueil');
    accueil.classList.remove('en-chargement');
    zoneProgression.hidden = true;
    boutonEntrer.hidden = true;
    texteProgression.textContent = '';
    etat.hidden = true;
    const message = accueil.querySelector('.accueil-erreur');
    message.textContent = 'La galerie 3D n’a pas pu s’ouvrir sur cet appareil. Les oeuvres restent visibles en liste.';
    message.hidden = false;
    boutonListe.focus();
  }
}

boutonEntrer.addEventListener('click', () => entrer3D());
boutonListe.addEventListener('click', () => ouvrirListe());
boutonListe3D.addEventListener('click', () => ouvrirListe());

// Bouton « précédent » du navigateur, ou lien modifié à la main.
const surAdresse = () => {
  if (mode === '3d') visite?.allerAdresse();
  else if (mode === 'liste') {
    const id = salleDeLAdresse();
    if (id) liste.allerA(id);
  }
};
window.addEventListener('popstate', surAdresse);
window.addEventListener('hashchange', surAdresse);

// La 3D se prépare pendant que l'accueil est affiché, juste après son premier affichage.
changerMode('accueil');
requestAnimationFrame(() => setTimeout(lancerPreparation, 0));
