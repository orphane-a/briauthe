// Textes dessinés dans un canvas pour la 3D : cartels des oeuvres et panneaux au-dessus des portes.
import { CanvasTexture, SRGBColorSpace } from 'three';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function texture(canvas, anisotropie) {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropie;
  return t;
}

/** Coupe un texte en lignes qui tiennent dans la largeur donnée (au plus maxLignes, avec « … »). */
function couper(ctx, texte, largeur, maxLignes) {
  const mots = texte.split(/\s+/);
  const lignes = [];
  let ligne = '';
  for (const mot of mots) {
    const essai = ligne ? `${ligne} ${mot}` : mot;
    if (ctx.measureText(essai).width <= largeur || !ligne) ligne = essai;
    else { lignes.push(ligne); ligne = mot; }
  }
  if (ligne) lignes.push(ligne);
  if (lignes.length > maxLignes) {
    lignes.length = maxLignes;
    let derniere = lignes[maxLignes - 1];
    while (derniere.length > 1 && ctx.measureText(`${derniere}…`).width > largeur) derniere = derniere.slice(0, -1);
    lignes[maxLignes - 1] = `${derniere}…`;
  }
  return lignes;
}

/** Cartel : fond crème, titre en serif, pastille « Nouveau » bordeaux si besoin. Proportions 2,5 : 1. */
export function texteCartel(titre, nouveau, anisotropie = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 500;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#F4F1EC';
  ctx.fillRect(0, 0, 500, 200);
  ctx.strokeStyle = '#D9DBDE';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 496, 196);

  let y = 34;
  if (nouveau) {
    ctx.font = `600 26px ${SANS}`;
    const largeur = ctx.measureText('Nouveau').width + 28;
    ctx.fillStyle = '#6D1A2B';
    ctx.beginPath();
    ctx.roundRect(28, y - 4, largeur, 38, 19);
    ctx.fill();
    ctx.fillStyle = '#F4F1EC';
    ctx.textBaseline = 'middle';
    ctx.fillText('Nouveau', 42, y + 15);
    y += 50;
  }
  ctx.fillStyle = '#2B2D31';
  ctx.textBaseline = 'top';
  ctx.font = `italic 40px ${SERIF}`;
  const lignes = couper(ctx, titre, 444, nouveau ? 2 : 3);
  for (const ligne of lignes) {
    ctx.fillText(ligne, 28, y);
    y += 48;
  }
  return texture(canvas, anisotropie);
}

/** Panneau au-dessus d'une porte : nom de la salle en serif crème sur anthracite. Proportions 4 : 1. */
export function textePanneau(nom, { miseEnAvant = false, anisotropie = 1 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = miseEnAvant ? '#6D1A2B' : '#2B2D31';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = '#F4F1EC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let taille = 96;
  ctx.font = `${taille}px ${SERIF}`;
  while (taille > 40 && ctx.measureText(nom).width > 940) {
    taille -= 4;
    ctx.font = `${taille}px ${SERIF}`;
  }
  const lignes = couper(ctx, nom, 940, 2);
  const hauteurLigne = taille * 1.1;
  let y = 128 - ((lignes.length - 1) * hauteurLigne) / 2 - (miseEnAvant ? 22 : 0);
  for (const ligne of lignes) {
    ctx.fillText(ligne, 512, y);
    y += hauteurLigne;
  }
  if (miseEnAvant) {
    ctx.font = `600 34px ${SANS}`;
    ctx.fillStyle = '#D9DBDE';
    ctx.fillText('NOUVEAUTÉS', 512, 214);
  }
  return texture(canvas, anisotropie);
}
