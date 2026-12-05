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
    { Guide }, { Plan }, { poseDeLaPiece }, passage,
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
    import('./passage.js'),
    policesPretes(),
  ]);
  const { agencerSalle, agencerHall, departDevant } = agencement;
  const { adressePour, distancePorte, salleDepuisAdresse, salleLaPlusRecente } = navigation;
  const {
    cheminPassage, depuisSas, lacetVersHall, limiterVisite, modeSaut, pieceCourante, poseSalle,
    PROFONDEUR_SAS, salleVoisine, versHall, versSas,
  } = passage;

  const galerie = new Galerie(canvas);
  const salles = catalogue.salles;
  const plusRecente = salleLaPlusRecente(salles);

  // Lien partagé vers une salle : ses miniatures comptent dans la barre, pour arriver devant des murs remplis.
  const premiere = salleDepuisAdresse(window.location.hash, salles);
  if (premiere >= 0) {
    await Promise.allSettled(salles[premiere].oeuvres.map((o) => progression.suivre(galerie.images.texture(o.images.mini), 0.25)));
  }

  function lancer() {
    // Tout est placé dans le repère du hall : chaque salle est posée derrière son arche (ticket 106).
    const hallPlan = agencerHall(salles.length);
    const portesHall = hallPlan.portes.map((p) => ({
      ...p,
      libelle: salles[p.index].nom,
      surtitre: `Salle ${String(p.index + 1).padStart(2, '0')}`,
      sousTitre: nombreOeuvres(salles[p.index].oeuvres.length),
      cible: p.index,
      miseEnAvant: p.index === plusRecente,
    }));
    const agencements = new Map();
    const agencementDe = (i) => {
      if (!agencements.has(i)) agencements.set(i, agencerSalle(salles[i].oeuvres));
      return agencements.get(i);
    };
    const poses = new Map();
    const poseDe = (i) => {
      if (!poses.has(i)) poses.set(i, poseSalle(hallPlan.portes[i], hallPlan, agencementDe(i)));
      return poses.get(i);
    };

    // Où l'on est : -1 = hall, sinon index de la salle. Au plus deux pièces construites : le hall et une salle.
    let ici = null;
    let hall = null;
    let salle = null; // { index, construite, pose, plan }
    let enTransition = false;
    let adresseAuPassage = true; // un saut venu du bouton « précédent » ne remet pas d'entrée dans l'historique
    let controles = null;
    // La guide accompagne la visite ; le plan du hall s'affiche sur ordinateur.
    const guide = new Guide(document.body, { mobile: galerie.mobile });
    const carte = new Plan(document.body);
    const mouvementReduit = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    function chargerHall() {
      if (hall) return;
      hall = construireSalle(hallPlan, {
        portes: portesHall, plaque: 'Briauthé', anisotropie: galerie.anisotropie, reflets: !galerie.mobile,
        // Décor seulement : ni passage, ni cible. L'empreinte (md5 du fichier) force le rechargement
        // quand l'image change, car le serveur garde les images 30 jours en cache sous le même nom.
        porteEntree: '/decor/porte-entree.webp?v=e5ee0e91',
        guide: poseDeLaPiece(-1, salles), // l'artiste accueille le visiteur, les mains ouvertes
      });
      hall.groupe.userData.piece = -1;
      galerie.ajouter(hall);
      if (salle?.pret) {
        hall.voisine(salle.index, true);
        salle.construite.voisine(-1, true);
      }
    }

    function libererSalle() {
      if (!salle) return;
      galerie.retirer(salle.construite);
      hall?.voisine(salle.index, false);
      salle = null;
      // Une seule salle à la fois : ses images partent avec elle.
      galerie.images.liberer();
    }

    /** La salle est prête : on la montre derrière son arche, à la place du décor factice, et on peut y entrer. */
    function montrerSalle(entree) {
      if (salle !== entree || entree.pret) return;
      entree.pret = true;
      entree.construite.groupe.visible = true;
      if (hall) {
        hall.voisine(entree.index, true);
        entree.construite.voisine(-1, true);
      }
      galerie.aRedessiner = true;
    }

    /**
     * Prépare la salle voisine sans figer l'image : ses textures partent vers la carte graphique une à la fois,
     * ses matières se compilent en tâche de fond, puis elle apparaît derrière l'arche.
     */
    async function preparerSalle(entree) {
      const { groupe, textures } = entree.construite;
      await Promise.all(textures.map((t) => galerie.images.televerser(t)));
      // Les miniatures d'abord (1,5 s au plus) : la salle apparaît avec ses oeuvres, pas avec des cadres vides.
      const miniatures = salles[entree.index].oeuvres.map((o) => galerie.images.texture(o.images.mini)
        .then((t) => galerie.images.televerser(t)).catch(() => {}));
      await Promise.race([Promise.allSettled(miniatures), attendre(1500)]);
      if (salle !== entree) return;
      groupe.visible = true; // la compilation ne regarde que les objets visibles
      const compilation = galerie.renderer.compileAsync(groupe, galerie.camera, galerie.scene);
      groupe.visible = false;
      try {
        await compilation;
      } catch {
        // Sans compilation en tâche de fond, elle se fera au premier affichage : ce n'est pas bloquant.
      }
      montrerSalle(entree);
    }

    /**
     * Construit la salle voisine (ou courante) ; ses images arrivent ensuite, miniature puis bonne taille.
     * immediat : saut sans marcher (fondu, lien partagé), la salle est montrée tout de suite.
     */
    function chargerSalle(index, { immediat = false } = {}) {
      if (salle?.index === index) {
        if (immediat) montrerSalle(salle);
        return;
      }
      libererSalle();
      const plan = agencementDe(index);
      const construite = construireSalle(plan, {
        oeuvres: salles[index].oeuvres,
        portes: [{ ...plan.porte, libelle: 'Hall', surtitre: 'Retour au', cible: -1 }],
        images: galerie.images,
        anisotropie: galerie.anisotropie,
        reflets: !galerie.mobile,
        guide: poseDeLaPiece(index, salles), // elle attend le visiteur, avec ses pinceaux
        sas: hallPlan.portes[index],
      });
      construite.groupe.userData.piece = index;
      construite.groupe.visible = false;
      const pose = poseDe(index);
      galerie.ajouter(construite, pose);
      salle = {
        index, construite, pose, plan, pret: false,
      };
      if (immediat) montrerSalle(salle);
      else preparerSalle(salle);
    }

    const pieceIci = () => (ici === -1 ? hall : salle?.construite);

    /** Collisions de la visite : de part et d'autre de la porte, et dans le sas. */
    function limiterIci(p) {
      return limiterVisite(p, {
        ici: ici === -1 ? 'hall' : 'salle',
        hall: hall ? { limites: hall.limites } : null,
        salle: salle?.pret ? { limites: salle.construite.limites, pose: salle.pose, porte: salle.plan.porte } : null,
      });
    }

    /** Tout ce qui dépend de la pièce courante, mis à jour au franchissement réel de la porte. */
    function arriverDans(index, depuis, { adresse = true } = {}) {
      ici = index;
      const nom = index < 0 ? 'Hall' : salles[index].nom;
      nomSalle.textContent = nom;
      surtitreSalle.textContent = index < 0 ? '' : `Salle ${index + 1} sur ${salles.length}`;
      document.body.dataset.piece = index < 0 ? 'hall' : 'salle';
      if (index < 0) {
        carte.afficher(hallPlan, salles, plusRecente);
        guide.arriver({
          piece: 'hall', pose: poseDeLaPiece(-1, salles), demo: catalogue.demo, retour: depuis !== null, nouveautes: salles[plusRecente]?.nom,
        });
      } else {
        // Sur ordinateur, le plan reste quelques secondes pour montrer dans quelle salle on est entré.
        if (depuis === -1 && !galerie.mobile) carte.montrerSalle(hallPlan, salles, index, plusRecente);
        else carte.masquer();
        guide.arriver({
          piece: 'salle', pose: poseDeLaPiece(index, salles), nom, nombreOeuvres: salles[index].oeuvres.length,
          presentation: salles[index].presentation,
        });
      }
      document.title = index >= 0 ? `${nom} · Briauthé` : 'Briauthé';
      if (adresse) {
        const cible = adressePour(index < 0 ? null : salles[index]);
        if (window.location.hash !== cible && !(cible === '#' && !window.location.hash)) {
          window.history.pushState(null, '', cible === '#' ? window.location.pathname + window.location.search : cible);
        }
      }
      galerie.aRedessiner = true;
    }

    /** Point d'arrivée d'un saut vers une pièce : juste après la porte d'une salle, ou devant l'arche quittée. */
    function arriveeVers(index, depuis) {
      if (index >= 0) {
        const pose = poseDe(index);
        return { ...versHall(pose, agencementDe(index).depart), lacet: lacetVersHall(pose, agencementDe(index).depart.regard) };
      }
      const porte = portesHall.find((p) => p.cible === depuis);
      const d = porte ? departDevant(porte, hallPlan.largeur, hallPlan.profondeur) : hallPlan.depart;
      return { x: d.x, z: d.z, lacet: d.regard };
    }

    /** Placement direct (après un bref fondu, ou sans effet si le mouvement est réduit). */
    async function sauter(index, { avecFondu, adresse = true }) {
      const depuis = ici;
      const arrivee = arriveeVers(index, depuis);
      if (avecFondu) {
        controles.suspendre();
        fondu.classList.add('visible');
        await attendre(DUREE_FONDU);
      }
      chargerHall(); // le hall reste construit pendant toute la visite
      if (index >= 0) chargerSalle(index, { immediat: true });
      else if (depuis !== null && depuis >= 0) chargerSalle(depuis, { immediat: true }); // devant l'arche quittée
      else libererSalle();
      galerie.placer(arrivee.x, arrivee.z, arrivee.lacet, 0);
      controles.synchroniser();
      arriverDans(index, depuis, { adresse });
      if (avecFondu) {
        // Une image pour que la nouvelle pièce soit dessinée sous le voile.
        await new Promise((resoudre) => { requestAnimationFrame(() => requestAnimationFrame(resoudre)); });
        fondu.classList.remove('visible');
        if (mode === '3d' && !vue.ouverte) controles.reprendre();
      }
    }

    /** Glissement en douceur vers la porte puis à travers elle ; renvoie la raison de fin du chemin. */
    function glisser(index) {
      const salleDuPassage = index >= 0 ? index : ici;
      const pose = poseDe(salleDuPassage);
      const arrivee = arriveeVers(index, ici);
      const chemin = cheminPassage(pose, index >= 0 ? 'salle' : 'hall', arrivee);
      return new Promise((resoudre) => { controles.suivreChemin(chemin, arrivee.lacet, resoudre); });
    }

    /** Changement de pièce sans marcher : bouton « Hall », porte touchée, plan, précédent, lien partagé. */
    async function allerA(index, { adresse = true } = {}) {
      if (enTransition || index === ici || ici === null) return;
      enTransition = true;
      adresseAuPassage = adresse;
      boutonHall.disabled = true; // un double clic ne lance pas deux passages
      try {
        const versSalleVoisine = (ici === -1 && index >= 0) || (ici >= 0 && index === -1);
        let distance = Infinity;
        if (versSalleVoisine) {
          const pose = poseDe(index >= 0 ? index : ici);
          const porte = depuisSas(pose, { t: 0, d: index >= 0 ? 0 : PROFONDEUR_SAS });
          distance = Math.hypot(galerie.camera.position.x - porte.x, galerie.camera.position.z - porte.z);
        }
        const choix = modeSaut(distance, mouvementReduit());
        if (choix === 'glisser') {
          const raison = await glisser(index);
          // Bloqué en chemin (la guide, la sculpture) : on termine par un bref fondu.
          if (raison === 'bloque' && ici !== index) await sauter(index, { avecFondu: !mouvementReduit(), adresse });
        } else {
          await sauter(index, { avecFondu: choix === 'fondu', adresse });
        }
      } finally {
        enTransition = false;
        adresseAuPassage = true;
        boutonHall.disabled = false;
      }
    }

    const masquerAide = montrerAide(aide, galerie.mobile);
    controles = new Controles(galerie, {
      // Une oeuvre de la pièce voisine, vue à travers l'arche, mène à cette pièce.
      surOeuvre: (oeuvre, piece) => {
        if (piece && piece === pieceIci() && ici >= 0) vue.ouvrir(salles[ici].oeuvres, oeuvre, { salle: salles[ici].nom });
        else if (piece && piece.groupe.userData.piece !== undefined) allerA(piece.groupe.userData.piece);
      },
      surPorte: (porte) => allerA(porte.cible),
      surGuide: (piece) => { if (piece === pieceIci()) guide.conseil(); },
      surPremierMouvement: masquerAide,
      limiter: limiterIci,
    });

    // À chaque image : pièce voisine à construire ou à libérer, et franchissement de la porte.
    galerie.chaqueImage(() => {
      if (ici === null) return false;
      const position = galerie.camera.position;
      if (ici === -1) {
        carte.suivre(position.x, position.z, galerie.camera.rotation.y);
        const arches = hallPlan.portes.map((p) => ({
          index: p.index, distance: distancePorte(position, p, hallPlan.largeur, hallPlan.profondeur),
        }));
        const voisine = salleVoisine(arches, salle?.index ?? null);
        if (voisine === null) libererSalle();
        else chargerSalle(voisine);
        if (salle?.pret && pieceCourante(versSas(salle.pose, position).d, 'hall') === 'salle') {
          arriverDans(salle.index, -1, { adresse: adresseAuPassage });
        }
      } else if (salle) {
        // Le hall reste construit : ressortir d'une salle ne demande rien à reconstruire.
        if (hall && pieceCourante(versSas(salle.pose, position).d, 'salle') === 'hall') {
          arriverDans(-1, salle.index, { adresse: adresseAuPassage });
        }
      }
      return false;
    });

    // En développement seulement : accès depuis la console pour vérifier mémoire et réglages.
    if (import.meta.env.DEV) {
      window.briautheDev = {
        galerie,
        memoire: () => {
          const textures = galerie.renderer.info.memory.textures;
          const texturesOeuvres = galerie.images.cache.size;
          return {
            pieces: [...galerie.pieces].map((p) => (p.groupe.userData.piece === -1 ? 'hall' : salles[p.groupe.userData.piece].id)),
            texturesOeuvres,
            texturesDecor: Math.max(0, textures - texturesOeuvres),
          };
        },
        ici: () => ici,
        allerA,
        controles,
        /** Place le visiteur devant une arche du hall (repère du hall), regard tourné vers elle, pour les essais. */
        devantArche: (i, distance = 2.5) => {
          const pose = poseDe(i);
          const p = depuisSas(pose, { t: 0, d: -distance });
          galerie.placer(p.x, p.z, pose.angle, 0);
          controles.synchroniser();
        },
      };
    }

    // Joystick sur les écrans tactiles ; il apparaît aussi au premier toucher sur un écran hybride.
    let joystick = galerie.mobile ? creerJoystick(document.body, controles) : null;
    window.addEventListener('pointerdown', (e) => {
      if (mode === '3d' && e.pointerType === 'touch' && !joystick) joystick = creerJoystick(document.body, controles);
    });

    boutonHall.addEventListener('click', () => allerA(-1));

    // Un lien partagé (#salle=...) ouvre directement la bonne salle ; sinon on arrive dans le hall.
    sauter(salleDepuisAdresse(window.location.hash, salles), { avecFondu: false, adresse: false });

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
