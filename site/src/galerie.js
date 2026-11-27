// Moteur de la galerie : rendu Three.js, caméra à hauteur d'yeux, salle affichée.
// Ne dessine que lorsque quelque chose a changé, pour épargner la batterie des téléphones.
import {
  Color, NeutralToneMapping, PerspectiveCamera, Scene, WebGLRenderer,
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

    // Téléphone : images « moyen » ; ordinateur : « grand ».
    this.images = new Images(this.reglages.taille, this.anisotropie);
    this.salle = null;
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
      if (this.salle?.groupe.userData.aRedessiner) {
        this.salle.groupe.userData.aRedessiner = false;
        this.aRedessiner = true;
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

  /** Remplace la salle affichée (l'ancienne est libérée) et place le visiteur. */
  afficher(salle, depart) {
    if (this.salle) {
      this.scene.remove(this.salle.groupe);
      this.salle.liberer();
    }
    this.salle = salle;
    this.scene.add(salle.groupe);
    this.camera.position.set(depart.x, HAUTEUR_YEUX, depart.z);
    this.camera.rotation.set(0, depart.regard, 0);
    this.aRedessiner = true;
  }
}
