// Zoom sur une oeuvre en grand : calculs purs (testés avec Vitest), sans toucher à la page.

export const ZOOM_MAX = 4;
export const ZOOM_DOUBLE_TOUCHER = 2.5;
export const SANS_ZOOM = Object.freeze({ e: 1, x: 0, y: 0 });

const borner = (v, min, max) => Math.min(max, Math.max(min, v));

/**
 * Nouveau zoom à l'échelle voulue, en gardant sous le doigt le même détail de l'image.
 * @param {{e:number,x:number,y:number}} zoom échelle et décalage actuels
 * @param {number} echelle échelle voulue
 * @param {{x:number,y:number}} point point visé, dans l'écran
 * @param {{x:number,y:number}} centre centre de l'image sans zoom, dans l'écran
 */
export function zoomerVers(zoom, echelle, point, centre) {
  const e = borner(echelle, 1, ZOOM_MAX);
  if (e === 1) return { ...SANS_ZOOM };
  const r = e / zoom.e;
  const dx = point.x - centre.x;
  const dy = point.y - centre.y;
  return { e, x: dx - (dx - zoom.x) * r, y: dy - (dy - zoom.y) * r };
}

// Sur un axe : l'image plus grande que l'écran ne laisse pas de vide au bord ; plus petite, elle est centrée.
function borneAxe(decalage, taille, centre, ecran) {
  if (taille <= ecran) return ecran / 2 - centre;
  return borner(decalage, ecran - centre - taille / 2, taille / 2 - centre);
}

/**
 * Retient l'image dans l'écran.
 * @param {{e:number,x:number,y:number}} zoom
 * @param {{x:number,y:number,largeur:number,hauteur:number}} image centre et taille sans zoom
 * @param {{largeur:number,hauteur:number}} ecran
 */
export function retenir(zoom, image, ecran) {
  if (zoom.e <= 1) return { ...SANS_ZOOM };
  return {
    e: zoom.e,
    x: borneAxe(zoom.x, image.largeur * zoom.e, image.x, ecran.largeur),
    y: borneAxe(zoom.y, image.hauteur * zoom.e, image.y, ecran.hauteur),
  };
}
