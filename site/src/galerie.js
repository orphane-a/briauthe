// Moteur de la galerie : rendu Three.js, caméra à hauteur d'yeux, salle affichée.
// Ne dessine que lorsque quelque chose a changé, pour épargner la batterie des téléphones.
import {
  AmbientLight, Color, DirectionalLight, HemisphereLight, NeutralToneMapping, PerspectiveCamera, Scene, WebGLRenderer,
} from 'three';
import { Images } from './images.js';
import {
  AjusteurRatio, COULEURS, estMobile, HAUTEUR_YEUX, ratioPixels, reglagesRendu,
} from './rendu.js';

export { estMobile };

export class Galerie {
  constructor(canvas) {
    this.canvas = canvas;
    this.mobile = estMobile();
    this.reglages = reglagesRendu(this.mobile, window.devicePixelRatio);
    this.renderer = new WebGLRenderer({ canvas, antialias: this.reglages.antialias, powerPreference: 'high-performance' });
    // Pas d'ombres portées en temps réel (spec §7) : l'éclairage doux suffit.
    this.renderer.shadowMap.enabled = this.reglages.ombres;
    // Rendu doux des lumières chaudes, sans brûler le crème des murs.
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.ajusteur = new AjusteurRatio(this.reglages.ratioMax, { fpsCible: this.reglages.fpsCible });
    this.renderer.setPixelRatio(this.ajusteur.ratio);
    this.anisotropie = Math.min(this.reglages.anisotropieMax, this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new Scene();
    this.scene.background = new Color(COULEURS.anthracite);
    this.camera = new PerspectiveCamera(65, 1, 0.05, 200);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(0, HAUTEUR_YEUX, 0);

    // Lumière chaude et douce, venue d'en haut, commune au hall et aux salles : pas de saut de teinte au passage.
    this.scene.add(new HemisphereLight(0xfff3e2, 0x5a524b, 2.1));
    this.scene.add(new AmbientLight(0xfff1e0, 0.45));
    const lumiere = new DirectionalLight(0xfff0dc, 0.9);
    lumiere.position.set(1.5, 13, 3);
    this.scene.add(lumiere);

    // Téléphone : images « moyen » ; ordinateur : « grand ».
    this.images = new Images(this.reglages.taille, this.anisotropie);
    // Les textures partent vers la carte graphique une à la fois, entre deux images, plutôt qu'au premier affichage.
    this.images.televerseur = (t) => this.renderer.initTexture(t);
    /** Pièces construites (au plus deux : la courante et sa voisine). */
    this.pieces = new Set();
    this.aRedessiner = true;
    this.avantImage = [];

    window.addEventListener('resize', () => this.redimensionner());
    this.redimensionner();

    let precedent = performance.now();
    let dessineeAvant = false;
    this.renderer.setAnimationLoop((maintenant) => {
      const ecart = (maintenant - precedent) / 1000;
      const dt = Math.min(ecart, 0.1);
      precedent = maintenant;
      for (const tache of this.avantImage) if (tache(dt)) this.aRedessiner = true;
      this.images.traiterEnvois();
      for (const piece of this.pieces) {
        if (piece.groupe.userData.aRedessiner) {
          piece.groupe.userData.aRedessiner = false;
          this.aRedessiner = true;
        }
      }
      if (this.aRedessiner) {
        this.aRedessiner = false;
        // Cadence mesurée seulement sur des images dessinées à la suite (on bouge) ; si l'appareil peine,
        // la résolution baisse d'un palier.
        if (dessineeAvant && this.ajusteur.mesurer(ecart) !== null) this.redimensionner();
        this.renderer.render(this.scene, this.camera);
        dessineeAvant = true;
      } else {
        dessineeAvant = false;
      }
    });
  }

  /** Ajoute une tâche appelée à chaque image ; elle renvoie vrai si la vue a changé. */
  chaqueImage(tache) {
    this.avantImage.push(tache);
  }

  redimensionner() {
    const largeur = window.innerWidth;
    const hauteur = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(this.ajusteur.ratio, ratioPixels(window.devicePixelRatio)));
    this.renderer.setSize(largeur, hauteur, false);
    this.camera.aspect = largeur / hauteur;
    // En portrait, on élargit un peu le champ pour ne pas avoir l'impression de regarder par un tube.
    this.camera.fov = this.camera.aspect < 1 ? 75 : 65;
    this.camera.updateProjectionMatrix();
    this.aRedessiner = true;
  }

  /** Ajoute une pièce construite à la scène, placée dans le repère du hall (pose : { x, z, angle }). */
  ajouter(piece, pose = { x: 0, z: 0, angle: 0 }) {
    piece.groupe.position.set(pose.x, 0, pose.z);
    piece.groupe.rotation.y = pose.angle;
    piece.groupe.updateMatrixWorld(true);
    this.pieces.add(piece);
    this.scene.add(piece.groupe);
    this.aRedessiner = true;
  }

  /** Retire une pièce de la scène et libère sa mémoire (géométries, matières, textures du décor). */
  retirer(piece) {
    if (!piece || !this.pieces.has(piece)) return;
    this.pieces.delete(piece);
    this.scene.remove(piece.groupe);
    piece.liberer();
    this.aRedessiner = true;
  }

  /** Place le visiteur (repère du hall), sans toucher au tangage si on ne le donne pas. */
  placer(x, z, lacet, tangage = this.camera.rotation.x) {
    this.camera.position.set(x, HAUTEUR_YEUX, z);
    this.camera.rotation.set(tangage, lacet, 0);
    this.aRedessiner = true;
  }
}
