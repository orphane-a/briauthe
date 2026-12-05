// Chargement des images des oeuvres : miniature d'abord, puis la bonne taille (spec §7).
// Les textures sont gardées en cache tant que la salle est affichée, puis libérées.
// Pour que la marche reste fluide (ticket 106) : les images sont décodées hors du fil principal
// (createImageBitmap), puis envoyées à la carte graphique une à la fois, avec un petit budget par image affichée.
import {
  ImageBitmapLoader, SRGBColorSpace, Texture, TextureLoader,
} from 'three';

/** Temps maximum (ms) passé à envoyer des textures à la carte graphique pendant une image. */
export const BUDGET_TELEVERSEMENT = 4;

/**
 * Prend dans la file les textures à envoyer pendant cette image : au moins une, puis tant que le budget le permet.
 * Module pur pour les tests : mesurer() donne le temps écoulé depuis le début de l'image.
 */
export function prochainsEnvois(file, mesurer, budget = BUDGET_TELEVERSEMENT) {
  const pris = [];
  while (file.length && (pris.length === 0 || mesurer() < budget)) pris.push(file.shift());
  return pris;
}

export class Images {
  /**
   * @param {'moyen'|'grand'} taille variante à afficher après la miniature
   * @param {number} anisotropie
   */
  constructor(taille, anisotropie = 1) {
    this.taille = taille;
    this.anisotropie = anisotropie;
    // Décodage hors du fil principal quand le navigateur le permet ; sinon, chargement classique.
    this.bitmap = typeof createImageBitmap === 'function';
    this.chargeur = this.bitmap
      ? new ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
      : new TextureLoader();
    /** @type {Map<string, Promise<import('three').Texture>>} */
    this.cache = new Map();
    this.enCours = 0;
    this.file = [];
    /** Textures prêtes, en attente d'envoi à la carte graphique : { texture, resoudre }. */
    this.envois = [];
    /** (texture) => void : envoi à la carte graphique (renderer.initTexture), branché par la galerie. */
    this.televerseur = null;
  }

  /** Crée la texture Three.js à partir de ce que le chargeur a rendu. */
  creerTexture(resultat) {
    let t = resultat;
    if (this.bitmap) {
      t = new Texture(resultat);
      t.flipY = false; // déjà retournée au décodage
      t.needsUpdate = true;
      // L'image décodée occupe de la mémoire hors de la carte graphique : on la ferme avec la texture.
      t.addEventListener('dispose', () => resultat.close?.());
    }
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = this.anisotropie;
    return t;
  }

  /** Promesse résolue une fois la texture envoyée à la carte graphique (sans à-coup au premier affichage). */
  televerser(t) {
    if (!this.televerseur || t.userData?.televersee) return Promise.resolve(t);
    return new Promise((resoudre) => { this.envois.push({ texture: t, resoudre }); });
  }

  /** À appeler à chaque image : envoie quelques textures dans le budget ; vrai si quelque chose a été envoyé. */
  traiterEnvois() {
    if (!this.envois.length) return false;
    const debut = performance.now();
    for (const { texture, resoudre } of prochainsEnvois(this.envois, () => performance.now() - debut)) {
      if (!texture.userData.liberee) {
        this.televerseur(texture);
        texture.userData.televersee = true;
      }
      resoudre(texture);
    }
    return true;
  }

  /** Une seule requête par adresse ; au plus 4 téléchargements en parallèle. */
  texture(url) {
    if (!this.cache.has(url)) {
      const promesse = new Promise((resoudre, rejeter) => {
        const lancer = () => {
          this.enCours += 1;
          this.chargeur.load(url, (resultat) => {
            this.suivant();
            resoudre(this.creerTexture(resultat));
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
    this.texture(oeuvre.images.mini).then((t) => this.televerser(t)).then((t) => { if (!definitive) afficher(t); }).catch(() => {});
    this.texture(oeuvre.images[this.taille]).then((t) => this.televerser(t)).then((t) => { definitive = true; afficher(t); })
      .catch(() => {});
  }

  /** Miniature seule, envoyée à la carte graphique : de quoi montrer une salle dès le début de la visite. */
  chargerMiniature(oeuvre, afficher) {
    return this.texture(oeuvre.images.mini).then((t) => this.televerser(t)).then(afficher).catch(() => {});
  }

  /** Image en bonne taille, chargée seulement pour la salle où l'on est ou dont on approche. */
  chargerGrande(oeuvre, afficher) {
    return this.texture(oeuvre.images[this.taille]).then((t) => this.televerser(t)).then(afficher).catch(() => {});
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
      promesse.then((t) => {
        if (t.userData) t.userData.liberee = true;
        t.dispose();
      }).catch(() => {});
    }
    // Les téléchargements pas encore commencés et devenus inutiles sont abandonnés ; ceux des adresses
    // gardées restent dans la file, sinon leur promesse ne se terminerait jamais (image grise au mur).
    this.file = this.file.filter((attente) => garder.has(attente.url));
  }
}
