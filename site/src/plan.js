// Plan du hall (maquette 02) : le hall presque octogonal, les salles autour, et le visiteur.
// Sur ordinateur seulement ; chaque salle du plan est un lien pour s'y rendre.

const NS = 'http://www.w3.org/2000/svg';
const MARGE = 3.2; // place autour du hall pour dessiner les salles, en mètres

function svg(nom, attributs = {}) {
  const el = document.createElementNS(NS, nom);
  for (const [cle, valeur] of Object.entries(attributs)) el.setAttribute(cle, String(valeur));
  return el;
}

/** Coins du hall, angles coupés compris, dans l'ordre (repère du plan : x à droite, z vers le bas). */
export function contourHall(largeur, profondeur, pan = 0) {
  const L = largeur / 2;
  const P = profondeur / 2;
  if (!pan) return [[-L, -P], [L, -P], [L, P], [-L, P]];
  return [
    [-L + pan, -P], [L - pan, -P], [L, -P + pan], [L, P - pan],
    [L - pan, P], [-L + pan, P], [-L, P - pan], [-L, -P + pan],
  ];
}

/** Rectangle d'une salle dessinée derrière son arche : { x, y, largeur, hauteur }. */
export function rectangleSalle(porte, largeur, profondeur, taille = 2.4) {
  const L = largeur / 2;
  const P = profondeur / 2;
  const l = porte.largeur + 0.6;
  switch (porte.mur) {
    case 'nord': return { x: porte.centre - l / 2, y: -P - taille - 0.3, largeur: l, hauteur: taille };
    case 'sud': return { x: porte.centre - l / 2, y: P + 0.3, largeur: l, hauteur: taille };
    case 'ouest': return { x: -L - taille - 0.3, y: porte.centre - l / 2, largeur: taille, hauteur: l };
    default: return { x: L + 0.3, y: porte.centre - l / 2, largeur: taille, hauteur: l };
  }
}

/** Trait de la porte d'entrée sur le plan : au centre du mur sud, de la largeur de la porte. */
export function traitEntree(largeur, profondeur, largeurPorte = 1.7) {
  const P = profondeur / 2;
  return { x1: -largeurPorte / 2, y1: P, x2: largeurPorte / 2, y2: P };
}

export class Plan {
  constructor(conteneur) {
    const el = document.createElement('nav');
    el.className = 'plan';
    el.setAttribute('aria-label', 'Plan du hall');
    el.hidden = true;
    el.innerHTML = '<p class="etiquette">Plan</p>';
    conteneur.append(el);
    this.el = el;
    this.visiteur = null;
    this.dernier = '';
  }

  /** Dessine le hall et ses salles. */
  afficher(hall, salles, salleMiseEnAvant = -1) {
    clearTimeout(this.minuterie);
    this.el.querySelector('svg')?.remove();
    this.el.querySelector('.plan-ici')?.remove();
    const L = hall.largeur / 2;
    const P = hall.profondeur / 2;
    const dessin = svg('svg', {
      viewBox: `${-L - MARGE} ${-P - MARGE} ${hall.largeur + 2 * MARGE} ${hall.profondeur + MARGE + 0.6}`,
      width: 164,
      role: 'group',
    });
    dessin.append(svg('polygon', {
      points: contourHall(hall.largeur, hall.profondeur, hall.panCoupe).map((c) => c.join(',')).join(' '),
      class: 'plan-hall',
    }));
    // Porte d'entrée : un trait court au milieu du mur sud, sans lien (ce n'est pas un passage).
    const entree = traitEntree(hall.largeur, hall.profondeur);
    dessin.append(svg('line', { ...entree, class: 'plan-entree' }));
    for (const porte of hall.portes) {
      const salle = salles[porte.index];
      const r = rectangleSalle(porte, hall.largeur, hall.profondeur);
      const lien = svg('a', { href: `#salle=${encodeURIComponent(salle.id)}`, 'aria-label': `Aller dans la salle ${salle.nom}` });
      const titre = svg('title');
      titre.textContent = salle.nom;
      lien.append(titre);
      lien.append(svg('rect', {
        x: r.x, y: r.y, width: r.largeur, height: r.hauteur, rx: 0.3,
        class: porte.index === salleMiseEnAvant ? 'plan-salle plan-nouveautes' : 'plan-salle',
      }));
      const numero = svg('text', { x: r.x + r.largeur / 2, y: r.y + r.hauteur / 2, class: 'plan-numero' });
      numero.textContent = String(porte.index + 1);
      lien.append(numero);
      dessin.append(lien);
    }
    this.visiteur = svg('g', { class: 'plan-visiteur' });
    this.visiteur.append(svg('path', { d: 'M0 0 L0 -1.6' }));
    this.visiteur.append(svg('circle', { r: 0.55 }));
    dessin.append(this.visiteur);
    this.el.append(dessin);
    this.el.hidden = false;
    this.dernier = '';
  }

  masquer() {
    clearTimeout(this.minuterie);
    this.el.hidden = true;
    this.el.querySelector('.plan-ici')?.remove();
  }

  /**
   * En entrant dans une salle (ordinateur) : le plan reste quelques secondes, le visiteur placé dans la bonne salle,
   * puis il se masque.
   */
  montrerSalle(hall, salles, index, salleMiseEnAvant = -1, duree = 4000) {
    this.afficher(hall, salles, salleMiseEnAvant);
    const porte = hall.portes.find((p) => p.index === index);
    if (porte) {
      const r = rectangleSalle(porte, hall.largeur, hall.profondeur);
      this.suivre(r.x + r.largeur / 2, r.y + r.hauteur / 2, 0);
      this.visiteur.querySelector('path')?.remove(); // dans la salle, on ne montre que le point
    }
    const ligne = document.createElement('p');
    ligne.className = 'plan-ici';
    ligne.textContent = `Tu es dans la salle ${salles[index]?.nom ?? ''}`;
    this.el.append(ligne);
    clearTimeout(this.minuterie);
    this.minuterie = setTimeout(() => this.masquer(), duree);
  }

  /** Place le visiteur sur le plan (appelé à chaque image ; ne touche au DOM que s'il a bougé). */
  suivre(x, z, lacet) {
    if (!this.visiteur || this.el.hidden) return;
    const transformation = `translate(${x.toFixed(2)} ${z.toFixed(2)}) rotate(${((-lacet * 180) / Math.PI).toFixed(1)})`;
    if (transformation === this.dernier) return;
    this.dernier = transformation;
    this.visiteur.setAttribute('transform', transformation);
  }
}
