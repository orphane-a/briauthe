// Textes dessinés dans un canvas pour la 3D : cartels des oeuvres et panneaux au-dessus des portes.
import { CanvasTexture, SRGBColorSpace } from 'three';

const SERIF = '"Cormorant Garamond", Georgia, "Times New Roman", serif';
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
    ctx.font = `600 30px ${SANS}`;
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
  ctx.font = `italic 600 44px ${SERIF}`;
  const lignes = couper(ctx, titre, 444, nouveau ? 2 : 3);
  for (const ligne of lignes) {
    ctx.fillText(ligne, 28, y);
    y += 48;
  }
  return texture(canvas, anisotropie);
}

/**
 * Nom peint sur le mur au-dessus d'un passage (ou plaque du hall), sur fond transparent :
 * petit surtitre espacé, nom en grand serif, sous-titre entre deux filets ou pastille « Nouveautés ».
 * clair : texte crème (sur le pan bordeaux) ; sinon bordeaux foncé sur le mur crème. Proportions 3,17 : 1.
 */
export function textePanneau(nom, {
  surtitre = '', sousTitre = '', miseEnAvant = false, clair = false, grand = false, filet = false, anisotropie = 1,
} = {}) {
  const L = 1024;
  const H = 324;
  const canvas = document.createElement('canvas');
  canvas.width = L;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const principal = clair ? '#F4F1EC' : '#4A1020';
  const secondaire = clair ? '#E3D3D6' : '#6B3A45';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Capitales espacées (espaces fines entre les lettres : letterSpacing n'existe pas partout).
  const espacer = (texte) => texte.toUpperCase().split('').join('\u200A\u200A');

  if (surtitre) {
    ctx.font = `600 34px ${SANS}`;
    ctx.fillStyle = secondaire;
    ctx.fillText(espacer(surtitre), L / 2, filet ? 32 : 40);
  }
  if (filet) {
    // Filet fin orné d'un petit losange, entre le surtitre et le nom (plaque du hall).
    ctx.fillStyle = secondaire;
    ctx.fillRect(L / 2 - 250, 69, 500, 3);
    ctx.beginPath();
    ctx.moveTo(L / 2, 58);
    ctx.lineTo(L / 2 + 11, 70.5);
    ctx.lineTo(L / 2, 83);
    ctx.lineTo(L / 2 - 11, 70.5);
    ctx.closePath();
    ctx.fill();
  }
  let taille = grand ? 200 : 140;
  ctx.font = `600 ${taille}px ${SERIF}`;
  while (taille > 84 && ctx.measureText(nom).width > 960) {
    taille -= 6;
    ctx.font = `600 ${taille}px ${SERIF}`;
  }
  ctx.fillStyle = principal;
  const lignes = couper(ctx, nom, 960, 2);
  const hauteurLigne = taille * 0.95;
  const yCentre = grand ? (filet ? 195 : 185) : 152;
  let y = yCentre - ((lignes.length - 1) * hauteurLigne) / 2;
  for (const ligne of lignes) {
    ctx.fillText(ligne, L / 2, y);
    y += hauteurLigne;
  }

  if (miseEnAvant) {
    ctx.font = `600 30px ${SANS}`;
    const libelle = espacer('Nouveautés');
    const largeur = ctx.measureText(libelle).width + 44;
    ctx.fillStyle = clair ? '#F4F1EC' : '#6D1A2B';
    ctx.beginPath();
    ctx.roundRect(L / 2 - largeur / 2, 250, largeur, 54, 27);
    ctx.fill();
    ctx.fillStyle = clair ? '#6D1A2B' : '#F4F1EC';
    ctx.fillText(libelle, L / 2, 278);
  } else if (sousTitre) {
    ctx.font = `500 38px ${SANS}`;
    ctx.fillStyle = secondaire;
    const largeur = ctx.measureText(sousTitre).width;
    ctx.fillText(sousTitre, L / 2, 278);
    ctx.fillStyle = principal;
    ctx.fillRect(L / 2 - largeur / 2 - 80, 277, 56, 2);
    ctx.fillRect(L / 2 + largeur / 2 + 24, 277, 56, 2);
  }
  return texture(canvas, anisotropie);
}
