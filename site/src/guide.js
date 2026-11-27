// La guide : l'artiste accompagne le visiteur (maquettes 01 et 02). Elle parle dans une bulle
// en entrant dans chaque pièce, et donne un conseil quand on la touche (à l'écran ou dans la 3D).

const NOMBRES = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'];

/** Nombre en lettres (au féminin : « une salle »), en chiffres au-delà de douze. */
export function enLettres(n, majuscule = false) {
  const mot = NOMBRES[n] ?? String(n);
  return majuscule ? mot.charAt(0).toUpperCase() + mot.slice(1) : mot;
}

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/**
 * Ce que dit la guide en arrivant dans une pièce.
 * @param {{piece:'hall'|'salle', nombreSalles?:number, retour?:boolean, nom?:string, nombreOeuvres?:number, mobile?:boolean}} c
 */
export function messageArrivee(c) {
  if (c.piece === 'hall') {
    if (c.retour) return 'Envie d’une autre salle ? Choisis une arche.';
    if (c.nombreSalles === 1) return 'Bienvenue ! Une salle t’attend, juste en face.';
    return `Bienvenue ! ${enLettres(c.nombreSalles, true)} salles à découvrir. Par laquelle veux-tu commencer ?`;
  }
  const geste = c.mobile ? 'Touche' : 'Clique sur';
  return `Voici la salle ${c.nom} : ${pluriel(c.nombreOeuvres, 'oeuvre')}. ${geste} une oeuvre pour la voir en grand.`;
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
    ].filter(Boolean);
  }
  return [
    'Approche-toi : sous chaque oeuvre, un petit cartel donne son titre.',
    c.mobile ? 'Touche le sol pour t’y rendre, glisse pour regarder autour.' : 'Double-clique au sol pour t’y rendre.',
    'Le bouton Retour, en haut à gauche, te ramène au hall.',
    'Le bouton en haut à droite montre toutes les oeuvres en liste.',
  ];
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

    const el = document.createElement('aside');
    el.className = 'guide';
    el.setAttribute('aria-label', 'La guide');
    el.innerHTML = `
      <p class="guide-bulle" role="status" aria-live="polite" hidden></p>
      <button type="button" class="guide-avatar" aria-label="Demander un conseil à la guide">
        <img src="/decor/artiste-presente.webp" alt="" width="337" height="1000" decoding="async">
      </button>`;
    conteneur.append(el);
    this.el = el;
    this.bulle = el.querySelector('.guide-bulle');
    this.image = el.querySelector('img');
    el.querySelector('.guide-avatar').addEventListener('click', () => this.conseil());
    this.bulle.addEventListener('click', () => this.taire());
  }

  /** Change de pièce : silhouette entière dans le hall, portrait dans les salles. */
  arriver(contexte) {
    this.contexte = { ...contexte, mobile: this.mobile };
    this.rang = 0;
    this.el.dataset.piece = contexte.piece;
    this.image.src = contexte.piece === 'hall' ? '/decor/artiste-presente.webp' : '/decor/artiste-salut.webp';
    this.dire(messageArrivee(this.contexte));
  }

  /** Conseil suivant (en boucle). */
  conseil() {
    const liste = conseils(this.contexte);
    this.dire(liste[this.rang % liste.length], 10000);
    this.rang += 1;
  }

  dire(texte, duree = 9000) {
    clearTimeout(this.minuterie);
    this.bulle.textContent = texte;
    this.bulle.hidden = false;
    this.bulle.classList.remove('disparait');
    this.minuterie = setTimeout(() => this.taire(), duree);
  }

  taire() {
    clearTimeout(this.minuterie);
    this.bulle.classList.add('disparait');
    this.minuterie = setTimeout(() => { this.bulle.hidden = true; }, 500);
  }
}
