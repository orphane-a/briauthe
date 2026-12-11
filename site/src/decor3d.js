// Textures dessinées dans un canvas pour l'ambiance de la galerie (d'après les maquettes) :
// béton ciré du sol, halo de lumière sur les murs, lueur de l'anneau du hall.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

/** Petit générateur pseudo-aléatoire : le sol a toujours le même grain d'une visite à l'autre. */
function aleatoire(graine) {
  let etat = graine >>> 0;
  return () => {
    etat = (etat * 1664525 + 1013904223) >>> 0;
    return etat / 4294967296;
  };
}

/**
 * Dessine une texture une seule fois pour toute la visite, puis en donne une copie à chaque pièce.
 * Les copies partagent l'image : le dessin et l'envoi à la carte graphique ne sont pas refaits
 * quand la pièce voisine se construit (ticket 106). Chaque pièce garde son propre réglage de répétition.
 */
function partagee(fabriquer) {
  let base = null;
  return (anisotropie = 1) => {
    if (!base) base = fabriquer();
    const t = base.clone();
    t.anisotropy = anisotropie;
    return t;
  };
}

function texture(canvas, anisotropie = 1) {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropie;
  return t;
}

/** Béton ciré : gris chaud, nuages plus clairs et plus sombres, fin grain. Se répète tous les 3 m environ. */
function dessinerBeton(anisotropie = 1) {
  const taille = 512;
  const canvas = document.createElement('canvas');
  canvas.width = taille;
  canvas.height = taille;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#78726b';
  ctx.fillRect(0, 0, taille, taille);
  const hasard = aleatoire(20261225);
  // Nuages : on dessine aussi de l'autre côté des bords pour que la répétition ne se voie pas.
  for (let i = 0; i < 90; i += 1) {
    const x = hasard() * taille;
    const y = hasard() * taille;
    const r = 30 + hasard() * 110;
    const clair = hasard() > 0.5;
    const alpha = 0.04 + hasard() * 0.07;
    for (const dx of [-taille, 0, taille]) {
      for (const dy of [-taille, 0, taille]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, clair ? `rgba(160,152,142,${alpha})` : `rgba(40,36,33,${alpha})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
  }
  // Grain fin
  const image = ctx.getImageData(0, 0, taille, taille);
  for (let i = 0; i < image.data.length; i += 4) {
    const n = (hasard() - 0.5) * 14;
    image.data[i] += n;
    image.data[i + 1] += n;
    image.data[i + 2] += n;
  }
  ctx.putImageData(image, 0, 0);
  const t = texture(canvas, anisotropie);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  return t;
}

/** Halo d'un spot sur le mur : ovale chaud, plus intense en haut, qui s'efface sur les bords. */
function dessinerHalo() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.translate(128, 112);
  ctx.scale(1, 1.25);
  const g = ctx.createRadialGradient(0, -12, 0, 0, 0, 104);
  g.addColorStop(0, 'rgba(255,236,206,0.95)');
  g.addColorStop(0.45, 'rgba(255,232,200,0.5)');
  g.addColorStop(1, 'rgba(255,230,196,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 104, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return texture(canvas);
}

/** Lueur au plafond autour de l'anneau lumineux du hall. */
export function textureLueurAnneau() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 60, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,244,224,0)');
  g.addColorStop(0.62, 'rgba(255,244,224,0.85)');
  g.addColorStop(0.72, 'rgba(255,244,224,0.35)');
  g.addColorStop(1, 'rgba(255,244,224,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return texture(canvas);
}

export const textureBeton = partagee(dessinerBeton);
export const textureHalo = partagee(dessinerHalo);
