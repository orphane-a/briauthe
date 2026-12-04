// Vue galerie à plat (spec §7, ticket 9) : une grille de miniatures par salle, sans 3D.
// Sert quand WebGL est absent, ou quand on choisit « Voir en liste ». Un toucher ouvre la même vue en grand.
// N'importe pas Three.js : elle doit marcher sur les navigateurs qui ne savent pas faire de 3D.
import { estNouvelle } from './catalogue.js';

/** Identifiant HTML de la section d'une salle. */
export const ancreSalle = (id) => `liste-${id}`;

/** « 1 oeuvre », « 12 oeuvres ». */
export function compteOeuvres(n) {
  return `${n} oeuvre${n > 1 ? 's' : ''}`;
}

export class VueAPlat {
  /**
   * @param {object} options
   * @param {import('./vue-oeuvre.js').VueOeuvre} options.vue vue en grand partagée avec la 3D
   * @param {boolean} options.avec3D afficher le bouton « Visiter en 3D »
   * @param {()=>void} options.surVisite3D
   */
  constructor({ vue, avec3D, surVisite3D }) {
    this.vue = vue;
    this.catalogue = null;
    const el = document.createElement('div');
    el.className = 'vue-plate';
    el.hidden = true;
    el.innerHTML = `
      <header class="vp-entete">
        <span class="vp-marque">Briauthé</span>
        <button type="button" class="vp-3d" ${avec3D ? '' : 'hidden'}>Visiter en 3D</button>
      </header>
      <main class="vp-contenu">
        <h1 class="vp-titre-page" tabindex="-1">Les oeuvres</h1>
        <p class="vp-message" hidden></p>
        <nav class="vp-sommaire" aria-label="Salles"></nav>
        <div class="vp-salles"></div>
      </main>`;
    document.body.append(el);
    this.el = el;
    this.message = el.querySelector('.vp-message');
    el.querySelector('.vp-3d').addEventListener('click', () => surVisite3D());
  }

  /** Construit la grille (une seule fois par catalogue). */
  remplir(catalogue) {
    if (this.catalogue === catalogue) return;
    this.catalogue = catalogue;
    const sommaire = this.el.querySelector('.vp-sommaire');
    const conteneur = this.el.querySelector('.vp-salles');
    sommaire.replaceChildren();
    conteneur.replaceChildren();

    for (const salle of catalogue.salles) {
      const lien = document.createElement('a');
      lien.href = `#salle=${encodeURIComponent(salle.id)}`;
      lien.textContent = salle.nom;
      lien.addEventListener('click', (e) => {
        e.preventDefault();
        this.allerA(salle.id);
      });
      sommaire.append(lien);

      const section = document.createElement('section');
      section.className = 'vp-salle';
      section.id = ancreSalle(salle.id);
      section.setAttribute('aria-labelledby', `${section.id}-titre`);
      const titre = document.createElement('h2');
      titre.id = `${section.id}-titre`;
      titre.textContent = salle.nom;
      const compte = document.createElement('span');
      compte.className = 'vp-compte';
      compte.textContent = compteOeuvres(salle.oeuvres.length);
      titre.append(' ', compte);

      const grille = document.createElement('ul');
      grille.className = 'vp-grille';
      for (const oeuvre of salle.oeuvres) {
        const li = document.createElement('li');
        const bouton = document.createElement('button');
        bouton.type = 'button';
        bouton.className = 'vp-oeuvre';
        const img = document.createElement('img');
        img.src = oeuvre.images.mini;
        img.srcset = `${oeuvre.images.mini} 256w, ${oeuvre.images.moyen} 1024w`;
        img.sizes = '(max-width: 600px) 45vw, 220px';
        img.alt = oeuvre.titre;
        img.width = oeuvre.largeur;
        img.height = oeuvre.hauteur;
        img.loading = 'lazy';
        img.decoding = 'async';
        const legende = document.createElement('span');
        legende.className = 'vp-legende';
        legende.textContent = oeuvre.titre;
        bouton.append(img, legende);
        if (estNouvelle(oeuvre.ajoutee_le)) {
          const pastille = document.createElement('span');
          pastille.className = 'vp-nouveau';
          pastille.textContent = 'Nouveau';
          bouton.append(pastille);
        }
        bouton.addEventListener('click', () => this.vue.ouvrir(salle.oeuvres, oeuvre, { salle: salle.nom }));
        li.append(bouton);
        grille.append(li);
      }
      section.append(titre, grille);
      conteneur.append(section);
    }
  }

  /**
   * @param {object} catalogue
   * @param {object} [options]
   * @param {string} [options.message] explication en haut (ex. pas de 3D sur ce navigateur)
   * @param {string|null} [options.salleId] salle à montrer d'emblée
   */
  afficher(catalogue, { message = '', salleId = null } = {}) {
    this.remplir(catalogue);
    this.message.textContent = message;
    this.message.hidden = !message;
    this.el.hidden = false;
    this.el.scrollTop = 0;
    if (salleId) this.allerA(salleId);
    this.el.querySelector('.vp-titre-page').focus?.({ preventScroll: true });
  }

  masquer() {
    this.el.hidden = true;
  }

  allerA(salleId) {
    document.getElementById(ancreSalle(salleId))?.scrollIntoView({ block: 'start' });
  }
}
