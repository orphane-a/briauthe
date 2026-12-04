// Contrôles du visiteur : glisser pour regarder (souris ou doigt), clavier pour avancer,
// double-clic (ordinateur) ou toucher (téléphone) au sol pour s'y rendre, clic sur une oeuvre ou une porte.
import { Raycaster, Vector2 } from 'three';
import {
  estToucheDeplacement, estUnToucher, intentionClavier, limiterTangage, nomTouche, pas,
  SENSIBILITE_GLISSER, VITESSE_MARCHE, VITESSE_ROTATION, versCible,
} from './deplacement.js';

/** Vrai si l'objet et tous ses parents sont visibles (le rayon de Three.js ignore la visibilité). */
function visible(objet) {
  for (let o = objet; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/** Écart d'angle ramené dans [-π, π]. */
function ecartAngle(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

export class Controles {
  /**
   * @param {import('./galerie.js').Galerie} galerie
   * @param {object} rappels
   * @param {(oeuvre:object, piece:object)=>void} [rappels.surOeuvre] clic ou toucher sur une oeuvre
   * @param {(porte:object, piece:object)=>void} [rappels.surPorte] clic ou toucher sur une porte
   * @param {(piece:object)=>void} [rappels.surGuide] clic ou toucher sur la guide
   * @param {()=>void} [rappels.surPremierMouvement] pour masquer l'aide
   * @param {(p:{x:number,z:number})=>{x:number,z:number}} rappels.limiter collisions (repère du hall)
   */
  constructor(galerie, rappels = {}) {
    this.galerie = galerie;
    this.camera = galerie.camera;
    this.canvas = galerie.canvas;
    this.rappels = rappels;
    this.actif = true;
    this.enfoncees = new Set();
    this.cible = null; // point du sol vers lequel on se rend
    this.chemin = null; // passage automatique : { points, lacet, surFin, temps, progres }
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
    this.terminerChemin('interrompu');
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

  /** Recale les angles après un placement direct. */
  synchroniser() {
    this.lacet = this.camera.rotation.y;
    this.tangage = this.camera.rotation.x;
    this.cible = null;
  }

  /**
   * Passage automatique (bouton « Hall », clic sur une porte) : on suit les points un à un, en tournant
   * doucement le regard vers lacetFinal. surFin('arrive' | 'interrompu' | 'bloque') à la fin.
   */
  suivreChemin(points, lacetFinal, surFin) {
    this.terminerChemin('interrompu');
    this.cible = null;
    this.chemin = { points: [...points], lacet: lacetFinal, surFin, temps: 0, progres: Infinity };
    this.galerie.aRedessiner = true;
  }

  /** @param {'arrive'|'interrompu'|'bloque'} raison */
  terminerChemin(raison) {
    const chemin = this.chemin;
    if (!chemin) return;
    this.chemin = null;
    chemin.surFin?.(raison);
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
    if (touche.oeuvre) this.rappels.surOeuvre?.(touche.oeuvre, touche.piece);
    else if (touche.porte) this.rappels.surPorte?.(touche.porte, touche.piece);
    else if (touche.guide) this.rappels.surGuide?.(touche.piece);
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
    if (touche?.oeuvre) this.rappels.surOeuvre?.(touche.oeuvre, touche.piece);
    else if (touche?.porte) this.rappels.surPorte?.(touche.porte, touche.piece);
    else if (touche?.guide) this.rappels.surGuide?.(touche.piece);
  }

  /**
   * Ce qui se trouve sous le pointeur, dans les pièces construites : oeuvre, porte, guide ou sol.
   * Le premier objet visible touché gagne : les murs cachent ce qui est derrière eux.
   */
  viser(clientX, clientY) {
    const pieces = [...this.galerie.pieces];
    if (!pieces.length) return null;
    const r = this.canvas.getBoundingClientRect();
    const ndc = new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const touches = this.raycaster.intersectObjects(pieces.map((p) => p.groupe), true);
    const premier = touches.find((t) => visible(t.object) && !t.object.userData.ignorer);
    if (!premier) return null;
    const piece = pieces.find((p) => {
      for (let o = premier.object; o; o = o.parent) if (o === p.groupe) return true;
      return false;
    });
    const d = premier.object.userData;
    if (d.oeuvre && premier.distance < 12) return { oeuvre: d.oeuvre, piece };
    if (d.porte) return { porte: d.porte, piece };
    if (d.guide && premier.distance < 14) return { guide: true, piece };
    if (d.sol) return { sol: true, point: premier.point, piece };
    return null;
  }

  allerVers(point) {
    // On s'arrête un peu avant les murs.
    const p = this.rappels.limiter({ x: point.x, z: point.z });
    this.terminerChemin('interrompu');
    this.cible = { x: p.x, z: p.z };
    this.premierMouvement();
  }

  mettreAJour(dt) {
    if (!this.galerie.pieces.size || !this.actif) return false;
    const cam = this.camera;
    const intention = intentionClavier(this.enfoncees);
    this.lacet += intention.tourner * VITESSE_ROTATION * dt;

    const avant = intention.avant + this.joystick.avant;
    const cote = intention.cote + this.joystick.cote;
    let x = cam.position.x;
    let z = cam.position.z;
    if ((avant || cote) && this.chemin) this.terminerChemin('interrompu'); // le visiteur reprend la main
    if (this.chemin) {
      const chemin = this.chemin;
      const suivant = versCible({ x, z }, chemin.points[0], dt, VITESSE_MARCHE * 1.6);
      if (suivant) ({ x, z } = suivant);
      else chemin.points.shift();
      // Le regard se tourne doucement vers la pièce d'arrivée.
      const ecart = ecartAngle(this.lacet, chemin.lacet);
      this.lacet += Math.sign(ecart) * Math.min(Math.abs(ecart), 2.2 * dt);
      this.tangage *= Math.max(0, 1 - 3 * dt);
      // Bloqué (obstacle sur le chemin) : on laisse l'appelant placer le visiteur directement.
      const reste = chemin.points.reduce((t, p, i, l) => t + Math.hypot(p.x - (i ? l[i - 1].x : x), p.z - (i ? l[i - 1].z : z)), 0);
      chemin.temps += dt;
      if (reste < chemin.progres - 0.05) {
        chemin.progres = reste;
        chemin.temps = 0;
      }
      if (!chemin.points.length) this.terminerChemin('arrive');
      else if (chemin.temps > 0.8) this.terminerChemin('bloque');
    } else if (avant || cote) {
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

    const p = this.rappels.limiter({ x, z });
    cam.position.x = p.x;
    cam.position.z = p.z;
    cam.rotation.y = this.lacet;
    cam.rotation.x = this.tangage;
    return true;
  }
}
