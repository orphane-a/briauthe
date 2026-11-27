// Vue oeuvre en grand (spec §3.4) : à plat, au-dessus de la 3D, avec titre, date d'ajout,
// précédente / suivante. Fermer ramène exactement au même endroit (la caméra n'a pas bougé).
import { dateLisible, estNouvelle } from './catalogue.js';

const icone = (trace) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="${trace}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CROIX = icone('M6 6l12 12M18 6L6 18');
const FLECHE_GAUCHE = icone('M15 5l-7 7 7 7');
const FLECHE_DROITE = icone('M9 5l7 7-7 7');

/** Index voisin, en boucle : après la dernière oeuvre, on revient à la première. */
export function indexVoisin(index, total, sens) {
  if (total <= 0) return 0;
  return (((index + sens) % total) + total) % total;
}

/** Interprète un balayage du doigt : vers le bas pour fermer, gauche/droite pour changer d'oeuvre. */
export function gesteBalayage(dx, dy, seuil = 60) {
  if (Math.abs(dy) > Math.abs(dx) && dy > seuil) return 'fermer';
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > seuil) return dx < 0 ? 'suivant' : 'precedent';
  return null;
}

export class VueOeuvre {
  /**
   * @param {object} options
   * @param {'moyen'|'grand'} options.taille variante affichée
   * @param {()=>void} options.surOuverture
   * @param {()=>void} options.surFermeture
   */
  constructor({ taille, surOuverture, surFermeture }) {
    this.taille = taille;
    this.surOuverture = surOuverture;
    this.surFermeture = surFermeture;
    this.oeuvres = [];
    this.index = 0;
    this.ouverte = false;
    this.construire();
  }

  construire() {
    const el = document.createElement('div');
    el.className = 'vue-oeuvre';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'vue-oeuvre-titre');
    el.innerHTML = `
      <button type="button" class="vo-fermer" aria-label="Fermer et revenir à la galerie">${CROIX}</button>
      <figure class="vo-figure">
        <div class="vo-cadre"><img class="vo-image" alt="" decoding="async"></div>
        <figcaption class="vo-legende">
          <p class="vo-compteur" aria-live="polite"></p>
          <h2 id="vue-oeuvre-titre" class="vo-titre"></h2>
          <span class="vo-nouveau" hidden>Nouveau</span>
          <p class="vo-date"></p>
        </figcaption>
      </figure>
      <button type="button" class="vo-nav vo-precedent" aria-label="Oeuvre précédente">${FLECHE_GAUCHE}</button>
      <button type="button" class="vo-nav vo-suivant" aria-label="Oeuvre suivante">${FLECHE_DROITE}</button>`;
    document.body.append(el);
    this.el = el;
    this.image = el.querySelector('.vo-image');
    this.titre = el.querySelector('.vo-titre');
    this.date = el.querySelector('.vo-date');
    this.nouveau = el.querySelector('.vo-nouveau');
    this.compteur = el.querySelector('.vo-compteur');
    this.boutonFermer = el.querySelector('.vo-fermer');

    this.boutonFermer.addEventListener('click', () => this.fermer());
    el.querySelector('.vo-precedent').addEventListener('click', () => this.aller(-1));
    el.querySelector('.vo-suivant').addEventListener('click', () => this.aller(1));
    // Un toucher sur le fond (hors image et boutons) ferme aussi.
    // (Safari iPhone envoie un clic retardé après le toucher qui a ouvert la vue : on l'ignore.)
    el.addEventListener('click', (e) => {
      if (performance.now() - this.ouverteLe < 400) return;
      if (e.target === el || e.target.classList.contains('vo-figure')) this.fermer();
    });

    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); this.fermer(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); this.aller(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); this.aller(1); }
      else if (e.key === 'Tab') this.garderFocus(e);
    });

    // Balayages au doigt
    let depart = null;
    el.addEventListener('pointerdown', (e) => { depart = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointerup', (e) => {
      if (!depart) return;
      const geste = gesteBalayage(e.clientX - depart.x, e.clientY - depart.y);
      depart = null;
      if (geste === 'fermer') this.fermer();
      else if (geste === 'suivant') this.aller(1);
      else if (geste === 'precedent') this.aller(-1);
    });
    el.addEventListener('pointercancel', () => { depart = null; });
  }

  /** Le focus clavier reste dans la vue tant qu'elle est ouverte. */
  garderFocus(e) {
    const boutons = [...this.el.querySelectorAll('button')].filter((b) => !b.hidden);
    const premier = boutons[0];
    const dernier = boutons[boutons.length - 1];
    if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
    else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
  }

  /** @param {{salle?:string}} [contexte] nom de la salle, affiché au-dessus du titre */
  ouvrir(oeuvres, oeuvre, { salle = '' } = {}) {
    this.salle = salle;
    this.oeuvres = oeuvres;
    this.index = Math.max(0, oeuvres.findIndex((o) => o.id === oeuvre.id));
    this.dernierFocus = document.activeElement;
    this.afficher();
    this.el.hidden = false;
    this.ouverte = true;
    this.ouverteLe = performance.now();
    requestAnimationFrame(() => this.el.classList.add('visible'));
    this.boutonFermer.focus({ preventScroll: true });
    this.surOuverture?.();
  }

  fermer() {
    if (!this.ouverte) return;
    this.ouverte = false;
    this.el.classList.remove('visible');
    this.el.hidden = true;
    this.image.removeAttribute('src');
    this.surFermeture?.();
    this.dernierFocus?.focus?.({ preventScroll: true });
  }

  aller(sens) {
    if (this.oeuvres.length < 2) return;
    this.index = indexVoisin(this.index, this.oeuvres.length, sens);
    this.afficher();
  }

  afficher() {
    const o = this.oeuvres[this.index];
    const multiple = this.oeuvres.length > 1;
    this.el.querySelectorAll('.vo-nav').forEach((b) => { b.hidden = !multiple; });
    this.titre.textContent = o.titre;
    this.date.textContent = o.ajoutee_le ? `Ajoutée le ${dateLisible(o.ajoutee_le)}` : '';
    this.nouveau.hidden = !estNouvelle(o.ajoutee_le);
    const position = multiple ? `${this.index + 1} sur ${this.oeuvres.length}` : '';
    this.compteur.textContent = [this.salle && `Salle ${this.salle}`, position].filter(Boolean).join(' · ');
    // Miniature tout de suite (déjà en cache), puis la bonne taille dès qu'elle est prête.
    this.image.alt = o.titre;
    this.image.width = o.largeur;
    this.image.height = o.hauteur;
    this.image.src = o.images.mini;
    const complete = new Image();
    const attendu = o.id;
    complete.onload = () => {
      if (this.ouverte && this.oeuvres[this.index]?.id === attendu) this.image.src = complete.src;
    };
    complete.src = o.images[this.taille];
    // On précharge les voisines pour que précédent / suivant soient immédiats.
    if (multiple) {
      for (const sens of [-1, 1]) new Image().src = this.oeuvres[indexVoisin(this.index, this.oeuvres.length, sens)].images[this.taille];
    }
  }
}
