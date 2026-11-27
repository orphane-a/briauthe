// Joystick virtuel en bas à gauche (téléphone) : on pose le pouce, on le pousse dans une direction.

/** Zone morte au centre, en fraction du rayon : un pouce posé sans bouger ne fait pas avancer. */
export const ZONE_MORTE = 0.18;

/**
 * Vecteur du joystick à partir du décalage du pouce (pixels écran, y vers le bas).
 * Renvoie avant (vers le haut de l'écran) et cote (vers la droite), chacun dans [-1, 1].
 */
export function vecteurJoystick(dx, dy, rayon) {
  const distance = Math.hypot(dx, dy);
  if (distance < rayon * ZONE_MORTE || rayon <= 0) return { avant: 0, cote: 0, x: dx, y: dy };
  const borne = Math.min(distance, rayon);
  const force = (borne - rayon * ZONE_MORTE) / (rayon * (1 - ZONE_MORTE));
  return {
    avant: (-dy / distance) * force,
    cote: (dx / distance) * force,
    // Position de la manette, gardée dans le cercle.
    x: (dx / distance) * borne,
    y: (dy / distance) * borne,
  };
}

/** Branche le joystick sur les contrôles. */
export function creerJoystick(conteneur, controles) {
  const socle = document.createElement('div');
  socle.className = 'joystick';
  socle.setAttribute('aria-hidden', 'true');
  const manette = document.createElement('div');
  manette.className = 'manette';
  socle.append(manette);
  conteneur.append(socle);

  let appui = null;
  const relacher = () => {
    appui = null;
    controles.joystick.avant = 0;
    controles.joystick.cote = 0;
    manette.style.transform = '';
    socle.classList.remove('actif');
  };
  socle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { socle.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
    const r = socle.getBoundingClientRect();
    appui = { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2, rayon: r.width / 2 };
    socle.classList.add('actif');
    controles.premierMouvement();
  });
  socle.addEventListener('pointermove', (e) => {
    if (!appui || e.pointerId !== appui.id) return;
    const v = vecteurJoystick(e.clientX - appui.cx, e.clientY - appui.cy, appui.rayon);
    controles.joystick.avant = v.avant;
    controles.joystick.cote = v.cote;
    manette.style.transform = `translate(${v.x}px, ${v.y}px)`;
  });
  socle.addEventListener('pointerup', relacher);
  socle.addEventListener('pointercancel', relacher);
  return socle;
}
