// Progression réelle du chargement (ticket 9) : chaque tâche a un poids, la barre avance quand elle finit.
// Module pur, testé avec Vitest.

export class Progression {
  /** @param {(fraction:number)=>void} [surChangement] appelé avec une valeur entre 0 et 1 */
  constructor(surChangement = () => {}) {
    this.surChangement = surChangement;
    this.total = 0;
    this.fait = 0;
  }

  get fraction() {
    return this.total === 0 ? 0 : Math.min(1, this.fait / this.total);
  }

  /**
   * Suit une promesse : son poids compte dans le total tout de suite, et dans le fait quand elle se termine
   * (réussie ou non : une image manquante ne doit pas bloquer la barre).
   * @template T
   * @param {Promise<T>} promesse
   * @param {number} [poids]
   * @returns {Promise<T>}
   */
  suivre(promesse, poids = 1) {
    this.total += poids;
    this.surChangement(this.fraction);
    const finir = () => {
      this.fait += poids;
      this.surChangement(this.fraction);
    };
    promesse.then(finir, finir);
    return promesse;
  }
}

/** « 0,4271 » → « 43 % » (texte de la barre, lu par les lecteurs d'écran). */
export function pourcentage(fraction) {
  const valeur = Math.round(Math.max(0, Math.min(1, Number(fraction) || 0)) * 100);
  return `${valeur} %`;
}

/**
 * Découpe le texte de dédicace en paragraphes HTML échappés : une ligne vide sépare deux paragraphes,
 * un simple retour à la ligne reste un retour à la ligne.
 */
export function dedicaceEnHtml(texte) {
  const echapper = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return String(texte ?? '')
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p.split('\n').map((l) => echapper(l.trim())).join('<br>')}</p>`)
    .join('\n');
}
