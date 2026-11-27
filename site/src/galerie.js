// Moteur de la galerie : rendu Three.js, caméra à hauteur d'yeux, salle affichée.
// Ne dessine que lorsque quelque chose a changé, pour épargner la batterie des téléphones.
import { Color, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { Images } from './images.js';
import { COULEURS, HAUTEUR_YEUX, ratioPixels } from './rendu.js';

/** Téléphone ou tablette : écran tactile sans souris. */
export function estMobile() {
  return window.matchMedia?.('(pointer: coarse)').matches ?? false;
}

export class Galerie {
  constructor(canvas) {
    this.canvas = canvas;
    this.mobile = estMobile();
    this.renderer = new WebGLRenderer({ canvas, antialias: !this.mobile || window.devicePixelRatio < 2, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(ratioPixels(window.devicePixelRatio));
    this.anisotropie = Math.min(this.mobile ? 2 : 8, this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new Scene();
    this.scene.background = new Color(COULEURS.anthracite);
    this.camera = new PerspectiveCamera(65, 1, 0.05, 200);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(0, HAUTEUR_YEUX, 0);

    // Téléphone : images « moyen » ; ordinateur : « grand ».
    this.images = new Images(this.mobile ? 'moyen' : 'grand', this.anisotropie);
    this.salle = null;
    this.aRedessiner = true;
    this.avantImage = [];

    window.addEventListener('resize', () => this.redimensionner());
    this.redimensionner();

    let precedent = performance.now();
    this.renderer.setAnimationLoop((maintenant) => {
      const dt = Math.min((maintenant - precedent) / 1000, 0.1);
      precedent = maintenant;
      for (const tache of this.avantImage) if (tache(dt)) this.aRedessiner = true;
      if (this.salle?.groupe.userData.aRedessiner) {
        this.salle.groupe.userData.aRedessiner = false;
        this.aRedessiner = true;
      }
      if (this.aRedessiner) {
        this.aRedessiner = false;
        this.renderer.render(this.scene, this.camera);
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
    this.renderer.setPixelRatio(ratioPixels(window.devicePixelRatio));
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
