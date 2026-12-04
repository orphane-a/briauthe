// La guide : l'artiste accompagne le visiteur. Son visage reste en bas à droite de l'écran, avec une bulle
// qui explique la navigation dans le hall et présente le thème de chaque salle (spec personnage, §4).
// Un clic sur l'avatar, ou sur sa silhouette dans la 3D, donne le conseil suivant.
import { urlVisage } from './personnage.js';

const NOMBRES = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'];

const DUREE_BULLE = 15000;
const CLE_HALL_VU = 'briauthe-guide-hall-vu';
const CLE_SILENCE = 'briauthe-guide-silence';

/** Nombre en lettres (au féminin : « une salle »), en chiffres au-delà de douze. */
export function enLettres(n, majuscule = false) {
  const mot = NOMBRES[n] ?? String(n);
  return majuscule ? mot.charAt(0).toUpperCase() + mot.slice(1) : mot;
}

const sansAccents = (texte) => texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Textes de démonstration : en attendant les vrais textes de l'artiste, chaque salle a de quoi se présenter.
const PRESENTATIONS_DEMO = {
  aquarelles: 'L’eau, la lumière et le hasard : l’aquarelle laisse la couleur couler, et c’est ce qui la rend vivante.',
  'paysages imaginaires': 'Des lieux qui n’existent nulle part, mais que l’on aimerait habiter.',
  emotions: 'Ici, chaque oeuvre est une humeur : joie, calme, tempête, tendresse.',
};
const PRESENTATION_GENERIQUE = 'Ici, l’artiste racontera bientôt ce qui l’a inspirée pour ce thème : les couleurs, les gestes, les souvenirs.';

/** Texte de présentation de la salle : celui de l'artiste s'il existe, sinon un texte de démonstration. */
export function presentationSalle(nom, presentation = '') {
  const vraie = String(presentation ?? '').trim();
  if (vraie) return vraie;
  return PRESENTATIONS_DEMO[sansAccents(String(nom ?? ''))] ?? PRESENTATION_GENERIQUE;
}

const nombreOeuvres = (n) => `${enLettres(n)} oeuvre${n > 1 ? 's' : ''}`;

/**
 * Ce que dit la guide en arrivant dans une pièce.
 * @param {{piece:'hall'|'salle', retour?:boolean, demo?:boolean, nom?:string, nombreOeuvres?:number,
 *   presentation?:string, mobile?:boolean}} c
 */
export function messageArrivee(c) {
  if (c.piece === 'hall') {
    if (c.retour) return 'Envie d’une autre salle ? Choisis une arche. 🙂';
    const deplacement = c.mobile
      ? 'Pousse le rond en bas à gauche pour marcher, et glisse pour regarder.'
      : 'Utilise les flèches ou ZQSD pour marcher, et la souris pour regarder autour de toi.';
    const demo = c.demo ? ' Tu es en mode démo : les oeuvres que tu verras sont des exemples.' : '';
    return `Bienvenue dans la galerie de Briauthé ! 👋${demo} ${deplacement} Passe une arche pour entrer dans une salle.`;
  }
  const n = c.nombreOeuvres ?? 0;
  return `Voici la salle ${c.nom} ✨ Elle rassemble ${nombreOeuvres(n)}. ${presentationSalle(c.nom, c.presentation)}`;
}

/**
 * Conseils donnés l'un après l'autre quand on touche la guide.
 * @param {{piece:'hall'|'salle', nouveautes?:string, mobile?:boolean}} c
 */
export function conseils(c) {
  if (c.piece === 'hall') {
    return [
      c.mobile
        ? 'Pousse le rond en bas à gauche pour marcher, ou touche une arche pour y aller.'
        : 'Marche vers une arche avec les flèches, ou clique sur le nom d’une salle.',
      c.nouveautes ? `Mes dernières oeuvres sont dans la salle ${c.nouveautes}.` : '',
      c.mobile ? '' : 'Le plan, en bas à gauche, montre où tu es. Clique sur une salle pour t’y rendre.',
      'Le bouton en haut à droite affiche toutes les oeuvres en liste.',
    ].filter(Boolean);
  }
  const geste = c.mobile ? 'Touche' : 'Clique sur';
  return [
    `${geste} une oeuvre pour la voir en grand. Sous chacune, un petit cartel donne son titre.`,
    c.mobile ? 'Touche le sol pour t’y rendre, glisse pour regarder autour de toi.' : 'Double-clique au sol pour t’y rendre.',
    'Le bouton Retour, en haut à gauche, te ramène au hall.',
    'Le bouton en haut à droite montre toutes les oeuvres en liste.',
  ];
}

function lire(cle) {
  try { return window.localStorage.getItem(cle); } catch { return null; }
}

function ecrire(cle, valeur) {
  try {
    if (valeur === null) window.localStorage.removeItem(cle);
    else window.localStorage.setItem(cle, valeur);
  } catch { /* stockage indisponible : le choix n'est simplement pas mémorisé */ }
}

export class Guide {
  /**
   * @param {HTMLElement} conteneur
   * @param {{mobile:boolean}} options
   */
  constructor(conteneur, { mobile }) {
    this.mobile = mobile;
    this.contexte = { piece: 'hall' };
    this.rang = 0;
    this.minuterie = null;
    this.attente = ''; // message d'arrivée gardé pour plus tard quand la guide ne parle pas d'elle-même
    this.silence = lire(CLE_SILENCE) === '1';

    const el = document.createElement('aside');
    el.className = 'guide';
    el.setAttribute('aria-label', 'La guide');
    el.innerHTML = `
      <div class="guide-bulle" role="status" aria-live="polite" hidden>
        <p class="guide-texte"></p>
        <button type="button" class="guide-silence"></button>
        <button type="button" class="guide-fermer" aria-label="Fermer la bulle">×</button>
      </div>
      <button type="button" class="guide-avatar" aria-label="Demander un conseil à la guide">
        <img src="${urlVisage(4)}" alt="" width="240" height="240" decoding="async">
        <span class="guide-point" hidden></span>
      </button>`;
    conteneur.append(el);
    this.el = el;
    this.bulle = el.querySelector('.guide-bulle');
    this.texte = el.querySelector('.guide-texte');
    this.image = el.querySelector('img');
    this.point = el.querySelector('.guide-point');
    this.boutonSilence = el.querySelector('.guide-silence');
    this.majBoutonSilence();
    el.querySelector('.guide-avatar').addEventListener('click', () => this.conseil());
    el.querySelector('.guide-fermer').addEventListener('click', () => this.taire());
    this.boutonSilence.addEventListener('click', () => this.basculerSilence());
  }

  /**
   * Change de pièce : le visage devient celui de la pose qui se tient dans la pièce.
   * Première visite du hall : la bulle s'ouvre ; ensuite, seul le point signale qu'elle a quelque chose à dire.
   */
  arriver(contexte) {
    this.contexte = { ...contexte, mobile: this.mobile };
    this.rang = 0;
    this.el.dataset.piece = contexte.piece;
    if (contexte.pose) this.image.src = urlVisage(contexte.pose);
    const message = messageArrivee(this.contexte);
    const dejaVuHall = contexte.piece === 'hall' && lire(CLE_HALL_VU) === '1';
    if (contexte.piece === 'hall') ecrire(CLE_HALL_VU, '1');
    if (this.silence || dejaVuHall) {
      this.taire(true);
      this.attente = message;
      this.point.hidden = false;
    } else {
      this.attente = '';
      this.dire(message);
    }
  }

  /** Le message d'arrivée s'il n'a pas encore été dit, sinon le conseil suivant (en boucle). */
  conseil() {
    if (this.attente) {
      const message = this.attente;
      this.attente = '';
      this.dire(message);
      return;
    }
    const liste = conseils(this.contexte);
    this.dire(liste[this.rang % liste.length]);
    this.rang += 1;
  }

  dire(texte, duree = DUREE_BULLE) {
    clearTimeout(this.minuterie);
    this.texte.textContent = texte;
    this.point.hidden = true;
    this.bulle.hidden = false;
    this.bulle.classList.remove('disparait');
    this.minuterie = setTimeout(() => this.taire(), duree);
  }

  taire(immediat = false) {
    clearTimeout(this.minuterie);
    if (immediat) {
      this.bulle.hidden = true;
      return;
    }
    this.bulle.classList.add('disparait');
    this.minuterie = setTimeout(() => { this.bulle.hidden = true; }, 500);
  }

  basculerSilence() {
    this.silence = !this.silence;
    ecrire(CLE_SILENCE, this.silence ? '1' : null);
    this.majBoutonSilence();
    this.taire();
  }

  majBoutonSilence() {
    this.boutonSilence.textContent = this.silence ? 'Reprendre la parole' : 'Ne plus me parler';
  }
}
