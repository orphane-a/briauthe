// Contrôles du visiteur : glisser pour regarder (souris ou doigt), clavier pour avancer,
// double-clic (ordinateur) ou toucher (téléphone) au sol pour s'y rendre, clic sur une oeuvre ou une porte.
import { Raycaster, Vector2 } from 'three';
import {
  estToucheDeplacement, estUnToucher, intentionClavier, limiter, limiterTangage, nomTouche, pas,
  SENSIBILITE_GLISSER, VITESSE_MARCHE, VITESSE_ROTATION, versCible,
} from './deplacement.js';

export class Controles {
  /**
   * @param {import('./galerie.js').Galerie} galerie
   * @param {object} rappels
   * @param {(oeuvre:object)=>void} [rappels.surOeuvre] clic ou toucher sur une oeuvre
   * @param {(porte:object)=>void} [rappels.surPorte] clic, toucher ou passage d'une porte
   * @param {()=>void} [rappels.surGuide] clic ou toucher sur la guide
   * @param {()=>void} [rappels.surPremierMouvement] pour masquer l'aide
   */
  constructor(galerie, rappels = {}) {
    this.galerie = galerie;
    this.camera = galerie.camera;
    this.canvas = galerie.canvas;
    this.rappels = rappels;
    this.actif = true;
    this.enfoncees = new Set();
    this.cible = null; // point du sol vers lequel on se rend
    this.joystick = { avant: 0, cote: 0 }; // rempli par le joystick virtuel (téléphone)
    this.appui = null;
    this.raycaster = new Raycaster();
    this.lacet = this.camera.rotation.y;
    this.tangage = 0;
    this.dejaBouge = false;

    this.brancher();
    galerie.chaqueImage((dt) => this.mettreAJour(dt));
  }

  /** Met les contrôles en pause (vue en grand ouverte). */
  suspendre() {
    this.actif = false;
    this.enfoncees.clear();
    this.cible = null;
    this.appui = null;
    this.joystick.avant = 0;
    this.joystick.cote = 0;
  }

  reprendre() {
    this.actif = true;
    this.galerie.aRedessiner = true;
  }

  /** Recale les angles après un changement de salle. */
  synchroniser() {
    this.lacet = this.camera.rotation.y;
    this.tangage = this.camera.rotation.x;
    this.cible = null;
  }

  brancher() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.appuyer(e));
    c.addEventListener('pointermove', (e) => this.bouger(e));
    c.addEventListener('pointerup', (e) => this.relacher(e));
    c.addEventListener('pointercancel', () => { this.appui = null; c.classList.remove('glisse'); });
    c.addEventListener('dblclick', (e) => this.doubleClic(e));
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (!this.actif || e.ctrlKey || e.metaKey || e.altKey) return;
      const nom = nomTouche(e);
      if (estToucheDeplacement(nom)) {
        e.preventDefault();
        this.enfoncees.add(nom);
        this.cible = null;
        this.premierMouvement();
      } else if (nom === 'Enter' && document.activeElement === c) {
        // Clavier : Entrée ouvre l'oeuvre (ou la porte) au centre de la vue.
        this.activerAuCentre();
      }
    });
    window.addEventListener('keyup', (e) => this.enfoncees.delete(nomTouche(e)));
    window.addEventListener('blur', () => this.enfoncees.clear());
  }

  premierMouvement() {
    if (this.dejaBouge) return;
    this.dejaBouge = true;
    this.rappels.surPremierMouvement?.();
  }

  appuyer(e) {
    if (!this.actif || (e.pointerType === 'mouse' && e.button !== 0)) return;
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
    this.appui = { id: e.pointerId, x: e.clientX, y: e.clientY, depart: { x: e.clientX, y: e.clientY }, temps: performance.now() };
  }

  bouger(e) {
    if (!this.appui || e.pointerId !== this.appui.id) {
      if (e.pointerType === 'mouse' && !this.appui) this.survoler(e);
      return;
    }
    const dx = e.clientX - this.appui.x;
    const dy = e.clientY - this.appui.y;
    this.appui.x = e.clientX;
    this.appui.y = e.clientY;
    if (estUnToucher(this.appui.depart, { x: e.clientX, y: e.clientY }, 0)) return;
    // On « attrape » la vue : glisser vers la droite fait tourner le regard vers la gauche.
    this.canvas.classList.add('glisse');
    this.lacet += dx * SENSIBILITE_GLISSER;
    this.tangage = limiterTangage(this.tangage + dy * SENSIBILITE_GLISSER);
    this.cible = null;
    this.galerie.aRedessiner = true;
    this.premierMouvement();
  }

  relacher(e) {
    const appui = this.appui;
    this.appui = null;
    this.canvas.classList.remove('glisse');
    if (!appui || e.pointerId !== appui.id || !this.actif) return;
    if (!estUnToucher(appui.depart, { x: e.clientX, y: e.clientY }, performance.now() - appui.temps)) return;
    const touche = this.viser(e.clientX, e.clientY);
    if (!touche) return;
    if (touche.oeuvre) this.rappels.surOeuvre?.(touche.oeuvre);
    else if (touche.porte) this.rappels.surPorte?.(touche.porte);
    else if (touche.guide) this.rappels.surGuide?.();
    // Au doigt, un toucher au sol suffit ; à la souris, il faut un double-clic.
    else if (touche.sol && e.pointerType !== 'mouse') this.allerVers(touche.point);
  }

  doubleClic(e) {
    if (!this.actif) return;
    const touche = this.viser(e.clientX, e.clientY);
    if (touche?.sol) this.allerVers(touche.point);
  }

  survoler(e) {
    const touche = this.viser(e.clientX, e.clientY);
    this.canvas.classList.toggle('cliquable', Boolean(touche?.oeuvre || touche?.porte || touche?.guide));
  }

  activerAuCentre() {
    const r = this.canvas.getBoundingClientRect();
    const touche = this.viser(r.left + r.width / 2, r.top + r.height / 2);
    if (touche?.oeuvre) this.rappels.surOeuvre?.(touche.oeuvre);
    else if (touche?.porte) this.rappels.surPorte?.(touche.porte);
    else if (touche?.guide) this.rappels.surGuide?.();
  }

  /** Ce qui se trouve sous le pointeur : oeuvre, porte ou sol (le plus proche gagne). */
  viser(clientX, clientY) {
    const salle = this.galerie.salle;
    if (!salle) return null;
    const r = this.canvas.getBoundingClientRect();
    const ndc = new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const cibles = [...salle.ciblesOeuvres, ...salle.ciblesPortes, ...(salle.ciblesGuide ?? []), salle.sol];
    const [premier] = this.raycaster.intersectObjects(cibles, false);
    if (!premier) return null;
    const d = premier.object.userData;
    if (d.oeuvre && premier.distance < 12) return { oeuvre: d.oeuvre };
    if (d.porte) return { porte: d.porte };
    if (d.guide && premier.distance < 14) return { guide: true };
    if (d.sol) return { sol: true, point: premier.point };
    return null;
  }

  allerVers(point) {
    const { limites } = this.galerie.salle;
    // On s'arrête un peu avant les murs.
    const p = limiter({ x: point.x, z: point.z }, limites, []);
    this.cible = { x: p.x, z: p.z };
    this.premierMouvement();
  }

  mettreAJour(dt) {
    const salle = this.galerie.salle;
    if (!salle || !this.actif) return false;
    const cam = this.camera;
    const intention = intentionClavier(this.enfoncees);
    this.lacet += intention.tourner * VITESSE_ROTATION * dt;

    const avant = intention.avant + this.joystick.avant;
    const cote = intention.cote + this.joystick.cote;
    let x = cam.position.x;
    let z = cam.position.z;
    if (avant || cote) {
      const [dx, dz] = pas(this.lacet, Math.max(-1, Math.min(1, avant)), Math.max(-1, Math.min(1, cote)), VITESSE_MARCHE * dt);
      x += dx;
      z += dz;
      this.cible = null;
    } else if (this.cible) {
      const suivant = versCible({ x, z }, this.cible, dt);
      if (suivant) ({ x, z } = suivant);
      else this.cible = null;
    }

    const bouge = x !== cam.position.x || z !== cam.position.z
      || this.lacet !== cam.rotation.y || this.tangage !== cam.rotation.x;
    if (!bouge) return false;

    const p = limiter({ x, z }, salle.limites, salle.portes);
    cam.position.x = p.x;
    cam.position.z = p.z;
    cam.rotation.y = this.lacet;
    cam.rotation.x = this.tangage;
    if (p.porte) {
      this.cible = null;
      this.enfoncees.clear();
      this.rappels.surPorte?.(p.porte);
    }
    return true;
  }
}
