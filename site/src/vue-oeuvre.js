// Vue oeuvre en grand (spec §3.4) : à plat, au-dessus de la 3D, avec titre, date d'ajout,
// précédente / suivante. Fermer ramène exactement au même endroit (la caméra n'a pas bougé).
import { dateLisible, estNouvelle } from './catalogue.js';
import { retenir, SANS_ZOOM, zoomerVers, ZOOM_DOUBLE_TOUCHER } from './zoom.js';

const icone = (trace) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="${trace}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CROIX = icone('M6 6l12 12M18 6L6 18');
const FLECHE_GAUCHE = icone('M15 5l-7 7 7 7');
const FLECHE_DROITE = icone('M9 5l7 7-7 7');
const LOUPE = icone('M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20M8 10.5h5M10.5 8v5');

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
    this.zoom = { ...SANS_ZOOM };
    this.gesteLe = 0;
    this.detailsDe = null;
    this.construire();
  }

  construire() {
    const el = document.createElement('div');
    el.className = 'vue-oeuvre';
    el.hidden = true;
    el.tabIndex = -1; // un clic sur l'image garde le clavier (Échap, flèches) dans la vue
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'vue-oeuvre-titre');
    el.innerHTML = `
      <button type="button" class="vo-fermer" aria-label="Fermer et revenir à la galerie">${CROIX}</button>
      <button type="button" class="vo-zoom" aria-label="Zoomer sur l’oeuvre" aria-pressed="false">${LOUPE}</button>
      <figure class="vo-figure">
        <div class="vo-cadre"><img class="vo-image" alt="" decoding="async" draggable="false"></div>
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
      if (this.zoom.e > 1 || performance.now() - this.gesteLe < 400) return;
      if (e.target === el || e.target.classList.contains('vo-figure')) this.fermer();
    });

    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); if (this.zoom.e > 1) this.dezoomer(); else this.fermer(); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); this.zoomer(this.zoom.e * 1.4); }
      else if (e.key === '-') { e.preventDefault(); this.zoomer(this.zoom.e / 1.4); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); this.aller(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); this.aller(1); }
      else if (e.key === 'Tab') this.garderFocus(e);
    });

    el.querySelector('.vo-zoom').addEventListener('click', () => {
      if (this.zoom.e > 1) this.dezoomer(); else this.zoomer(ZOOM_DOUBLE_TOUCHER);
    });
    this.brancherGestes(el);
  }

  /** Balayages, pincement, double toucher, molette et déplacement de l'image zoomée. */
  brancherGestes(el) {
    const doigts = new Map();
    let depart = null; // premier doigt posé, pour reconnaître un balayage ou un toucher
    let ecart = 0; // distance entre deux doigts
    let dernierToucher = null;
    const milieu = () => {
      const [a, b] = [...doigts.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    let centreDoigts = null;

    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (doigts.size === 1) depart = { x: e.clientX, y: e.clientY, pince: false };
      if (doigts.size === 2) {
        const m = milieu();
        ecart = m.d;
        centreDoigts = m;
        if (depart) depart.pince = true;
      }
    });

    el.addEventListener('pointermove', (e) => {
      const avant = doigts.get(e.pointerId);
      if (!avant) return;
      // Bouton de souris relâché hors de la fenêtre : on oublie le geste.
      if (e.pointerType === 'mouse' && e.buttons === 0) { doigts.clear(); depart = null; return; }
      doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (doigts.size === 2) {
        const m = milieu();
        if (ecart > 0) this.zoomer(this.zoom.e * (m.d / ecart), m, { x: m.x - centreDoigts.x, y: m.y - centreDoigts.y });
        ecart = m.d;
        centreDoigts = m;
        this.gesteLe = performance.now();
      } else if (this.zoom.e > 1) {
        this.deplacer(e.clientX - avant.x, e.clientY - avant.y);
        if (depart && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > 8) this.gesteLe = performance.now();
      }
    });

    el.addEventListener('pointerup', (e) => {
      if (!doigts.delete(e.pointerId) || doigts.size > 0 || !depart) return;
      const { x, y, pince } = depart;
      depart = null;
      if (pince) { this.gesteLe = performance.now(); return; }
      const dx = e.clientX - x;
      const dy = e.clientY - y;
      if (Math.hypot(dx, dy) < 12) {
        // Deux touchers rapprochés sur l'image : zoomer, ou revenir à l'image entière.
        const maintenant = performance.now();
        const double = dernierToucher && maintenant - dernierToucher.t < 350
          && Math.hypot(e.clientX - dernierToucher.x, e.clientY - dernierToucher.y) < 40;
        if (double && (e.target === this.image || this.zoom.e > 1)) {
          dernierToucher = null;
          this.gesteLe = maintenant;
          if (this.zoom.e > 1) this.dezoomer();
          else this.zoomer(ZOOM_DOUBLE_TOUCHER, { x: e.clientX, y: e.clientY });
        } else {
          dernierToucher = { t: maintenant, x: e.clientX, y: e.clientY };
        }
        return;
      }
      if (this.zoom.e > 1) return;
      const geste = gesteBalayage(dx, dy);
      if (geste === 'fermer') this.fermer();
      else if (geste === 'suivant') this.aller(1);
      else if (geste === 'precedent') this.aller(-1);
    });

    el.addEventListener('pointercancel', (e) => { doigts.delete(e.pointerId); depart = null; });

    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomer(this.zoom.e * Math.exp(-e.deltaY * 0.002), { x: e.clientX, y: e.clientY });
    }, { passive: false });

    window.addEventListener('resize', () => { if (this.ouverte) this.dezoomer(); });
  }

  /** Centre et taille de l'image sans zoom, à l'écran. */
  mesurer() {
    const r = this.image.getBoundingClientRect();
    const { e, x, y } = this.zoom;
    return { x: r.left + r.width / 2 - x, y: r.top + r.height / 2 - y, largeur: r.width / e, hauteur: r.height / e };
  }

  zoomer(echelle, point, glisse = { x: 0, y: 0 }) {
    const image = this.mesurer();
    const z = zoomerVers(this.zoom, echelle, point ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 }, image);
    this.appliquer({ e: z.e, x: z.x + glisse.x, y: z.y + glisse.y }, image);
  }

  deplacer(dx, dy) {
    this.appliquer({ e: this.zoom.e, x: this.zoom.x + dx, y: this.zoom.y + dy }, this.mesurer());
  }

  dezoomer() {
    this.appliquer({ ...SANS_ZOOM });
  }

  appliquer(zoom, image) {
    this.zoom = image ? retenir(zoom, image, { largeur: window.innerWidth, hauteur: window.innerHeight }) : zoom;
    const { e, x, y } = this.zoom;
    const actif = e > 1;
    this.image.style.transform = actif ? `translate(${x}px, ${y}px) scale(${e})` : '';
    this.el.classList.toggle('zoomee', actif);
    const bouton = this.el.querySelector('.vo-zoom');
    bouton.setAttribute('aria-pressed', String(actif));
    bouton.setAttribute('aria-label', actif ? 'Revoir l’oeuvre entière' : 'Zoomer sur l’oeuvre');
    if (actif) this.chargerDetails();
  }

  /** Au premier zoom, on va chercher la plus grande version de l'image (utile sur téléphone). */
  chargerDetails() {
    const o = this.oeuvres[this.index];
    if (!o.images.grand || this.detailsDe === o.id) return;
    this.detailsDe = o.id;
    const grande = new Image();
    grande.onload = () => {
      if (this.ouverte && this.detailsDe === o.id) this.image.src = grande.src;
    };
    grande.src = o.images.grand;
  }

  /** Le focus clavier reste dans la vue tant qu'elle est ouverte. */
  garderFocus(e) {
    const boutons = [...this.el.querySelectorAll('button')]
      .filter((b) => !b.hidden && !(this.zoom.e > 1 && b.classList.contains('vo-nav')));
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
    this.dezoomer();
    this.detailsDe = null;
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
    this.dezoomer();
    this.detailsDe = null;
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
      // Si la grande version a été demandée pour le zoom, on ne la remplace pas.
      if (this.ouverte && this.oeuvres[this.index]?.id === attendu && this.detailsDe !== attendu) this.image.src = complete.src;
    };
    complete.src = o.images[this.taille];
    // On précharge les voisines pour que précédent / suivant soient immédiats.
    if (multiple) {
      for (const sens of [-1, 1]) new Image().src = this.oeuvres[indexVoisin(this.index, this.oeuvres.length, sens)].images[this.taille];
    }
  }
}
