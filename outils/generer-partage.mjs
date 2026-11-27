// Génère l'image d'aperçu de partage (site/public/partage.jpg, 1200 × 630) à partir d'une oeuvre de démo
// (libre de droits) : aucune vraie oeuvre n'est publiée dans le dépôt.
// Usage : node outils/generer-partage.mjs [image-source]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2] ?? path.join(RACINE, 'site/public/demo/aquarelles/demo-aqu-04-1600.webp');
const sortie = path.join(RACINE, 'site/public/partage.jpg');

const L = 1200;
const H = 630;
const COTE = 470; // place de l'oeuvre

const oeuvre = await sharp(source).resize(COTE, COTE, { fit: 'inside' }).toBuffer({ resolveWithObject: true });
const { width: lo, height: ho } = oeuvre.info;
const x = 110 + Math.round((COTE - lo) / 2);
const y = Math.round((H - ho) / 2);

const fond = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${H}">
  <defs><radialGradient id="g" cx="0.3" cy="0.45" r="0.8"><stop offset="0" stop-color="#4a2430"/><stop offset="1" stop-color="#2B2D31"/></radialGradient></defs>
  <rect width="${L}" height="${H}" fill="url(#g)"/>
  <rect x="${x - 14}" y="${y - 14}" width="${lo + 28}" height="${ho + 28}" fill="#F4F1EC"/>
  <rect x="${x - 3}" y="${y - 3}" width="${lo + 6}" height="${ho + 6}" fill="#2B2D31"/>
  <text x="680" y="300" font-family="Georgia, 'Times New Roman', serif" font-size="96" fill="#F4F1EC">Briauthé</text>
  <rect x="684" y="335" width="70" height="4" fill="#6D1A2B"/>
  <text x="682" y="395" font-family="Georgia, serif" font-style="italic" font-size="34" fill="#D9DBDE">Une galerie d’art à visiter</text>
  <text x="682" y="440" font-family="Georgia, serif" font-style="italic" font-size="34" fill="#D9DBDE">en 3D, salle après salle</text>
</svg>`);

await sharp(fond)
  .composite([{ input: oeuvre.data, left: x, top: y }])
  .jpeg({ quality: 82, mozjpeg: true })
  .toFile(sortie);
console.log(`Image de partage écrite : ${sortie}`);
