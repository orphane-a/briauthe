// Chargement des images des oeuvres : miniature d'abord, puis la bonne taille (spec §7).
// Les textures sont gardées en cache tant que la salle est affichée, puis libérées.
import { SRGBColorSpace, TextureLoader } from 'three';

export class Images {
  /**
   * @param {'moyen'|'grand'} taille variante à afficher après la miniature
   * @param {number} anisotropie
   */
  constructor(taille, anisotropie = 1) {
    this.taille = taille;
    this.anisotropie = anisotropie;
    this.chargeur = new TextureLoader();
    /** @type {Map<string, Promise<import('three').Texture>>} */
    this.cache = new Map();
    this.enCours = 0;
    this.file = [];
  }

  /** Une seule requête par adresse ; au plus 4 téléchargements en parallèle. */
  texture(url) {
    if (!this.cache.has(url)) {
      const promesse = new Promise((resoudre, rejeter) => {
        const lancer = () => {
          this.enCours += 1;
          this.chargeur.load(url, (t) => {
            t.colorSpace = SRGBColorSpace;
            t.anisotropy = this.anisotropie;
            this.suivant();
            resoudre(t);
          }, undefined, (erreur) => {
            this.cache.delete(url);
            this.suivant();
            rejeter(erreur);
          });
        };
        if (this.enCours < 4) lancer();
        else this.file.push({ url, lancer });
      });
      this.cache.set(url, promesse);
    }
    return this.cache.get(url);
  }

  suivant() {
    this.enCours -= 1;
    const attente = this.file.shift();
    if (attente) attente.lancer();
  }

  /** Appelle afficher(texture) avec la miniature, puis avec la bonne taille. */
  charger(oeuvre, afficher) {
    let definitive = false;
    this.texture(oeuvre.images.mini).then((t) => { if (!definitive) afficher(t); }).catch(() => {});
    this.texture(oeuvre.images[this.taille]).then((t) => { definitive = true; afficher(t); }).catch(() => {});
  }

  /** Précharge les miniatures d'une salle (approche d'une porte). */
  precharger(oeuvres) {
    for (const o of oeuvres) this.texture(o.images.mini).catch(() => {});
  }

  /**
   * Libère toutes les textures sauf celles des adresses gardées : la mémoire de la carte graphique
   * est rendue dès qu'on quitte une salle (spec §7).
   */
  liberer(garder = new Set()) {
    for (const [url, promesse] of this.cache) {
      if (garder.has(url)) continue;
      this.cache.delete(url);
      promesse.then((t) => t.dispose()).catch(() => {});
    }
    // Les téléchargements pas encore commencés et devenus inutiles sont abandonnés ; ceux des adresses
    // gardées restent dans la file, sinon leur promesse ne se terminerait jamais (image grise au mur).
    this.file = this.file.filter((attente) => garder.has(attente.url));
  }
}
