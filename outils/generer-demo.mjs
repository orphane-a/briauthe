// Génère le catalogue de démo (site/public/demo) : 2 salles, 6 et 25 oeuvres abstraites.
// Les images sont dessinées en SVG puis converties en WEBP par sharp : libres de droits et légères.
// Usage : node outils/generer-demo.mjs
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'site', 'public', 'demo');

const PALETTES = [
  ['#2B2D31', '#6D1A2B', '#F4F1EC', '#D9DBDE', '#B5838D'],
  ['#264653', '#2A9D8F', '#E9C46A', '#F4A261', '#E76F51'],
  ['#3D405B', '#81B29A', '#F2CC8F', '#E07A5F', '#F4F1DE'],
  ['#5F0F40', '#9A031E', '#FB8B24', '#E36414', '#0F4C5C'],
  ['#1D3557', '#457B9D', '#A8DADC', '#F1FAEE', '#E63946'],
];

const FORMATS = [
  [3000, 2000], [2000, 3000], [2400, 2400], [3200, 1800], [2000, 2600], [2800, 2100],
];

const SALLES = [
  {
    id: 'aquarelles',
    nom: 'Aquarelles',
    titres: [
      'Le port au matin', 'Brume sur la Loire', 'Jardin d’hiver',
      'Les toits rouges', 'Marée basse', 'Cerisiers en avril',
    ],
  },
  {
    id: 'paysages-imaginaires',
    nom: 'Paysages imaginaires',
    titres: [
      'Colline bordeaux', 'Le grand silence', 'Soleil couchant n°1', 'Soleil couchant n°2',
      'Rivière de verre', 'La forêt bleue', 'Dunes', 'Orage sur la mer', 'Les trois lunes',
      'Ville flottante', 'Champ de lavande', 'Le phare', 'Aube', 'Archipel', 'Vent du nord',
      'Le pont', 'Falaises', 'Neige tardive', 'Clairière', 'Le lac gelé', 'Mirage',
      'Volcan endormi', 'Prairie', 'Les nuages', 'Nuit d’été',
    ],
  },
];

/** Générateur pseudo-aléatoire reproductible. */
function hasard(graine) {
  let etat = graine >>> 0;
  return () => {
    etat = (etat * 1664525 + 1013904223) >>> 0;
    return etat / 2 ** 32;
  };
}

function dessiner(largeur, hauteur, graine) {
  const r = hasard(graine);
  const p = PALETTES[graine % PALETTES.length];
  const choix = () => p[Math.floor(r() * p.length)];
  const formes = [];
  for (let i = 0; i < 9; i += 1) {
    const x = r() * largeur;
    const y = r() * hauteur;
    const t = (0.15 + r() * 0.45) * Math.min(largeur, hauteur);
    const opacite = (0.45 + r() * 0.5).toFixed(2);
    if (r() < 0.5) {
      formes.push(`<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${t.toFixed(0)}" fill="${choix()}" opacity="${opacite}"/>`);
    } else {
      const angle = (r() * 60 - 30).toFixed(1);
      formes.push(`<rect x="${(x - t / 2).toFixed(0)}" y="${(y - t / 3).toFixed(0)}" width="${t.toFixed(0)}" height="${(t / 1.5).toFixed(0)}" fill="${choix()}" opacity="${opacite}" transform="rotate(${angle} ${x.toFixed(0)} ${y.toFixed(0)})"/>`);
    }
  }
  const horizon = (0.45 + r() * 0.3) * hauteur;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${largeur}" height="${hauteur}">
<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p[3]}"/><stop offset="1" stop-color="${p[2]}"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#f)"/>
<rect y="${horizon.toFixed(0)}" width="100%" height="${(hauteur - horizon).toFixed(0)}" fill="${p[0]}" opacity="0.35"/>
${formes.join('\n')}
</svg>`;
}

const TAILLES = { grand: 1600, moyen: 1024, mini: 256 };

async function main() {
  await rm(RACINE, { recursive: true, force: true });
  const catalogue = { genere_le: '2026-11-27T12:00:00+01:00', salles: [] };
  let graine = 7;

  for (const salle of SALLES) {
    await mkdir(path.join(RACINE, salle.id), { recursive: true });
    const oeuvres = [];
    for (const [i, titre] of salle.titres.entries()) {
      graine += 1;
      const [largeur, hauteur] = FORMATS[(i + salle.id.length) % FORMATS.length];
      // Dessin en petit (les formes sont nettes à toute taille), puis variantes.
      const echelle = 1024 / Math.max(largeur, hauteur);
      const svg = Buffer.from(dessiner(Math.round(largeur * echelle), Math.round(hauteur * echelle), graine));
      const id = `demo-${salle.id.slice(0, 3)}-${String(i + 1).padStart(2, '0')}`;
      const images = {};
      for (const [nomTaille, cote] of Object.entries(TAILLES)) {
        const fichier = `${salle.id}/${id}-${cote}.webp`;
        await sharp(svg, { density: 72 * (cote / 1024) })
          .resize(cote, cote, { fit: 'inside' })
          .webp({ quality: nomTaille === 'mini' ? 60 : 72 })
          .toFile(path.join(RACINE, fichier));
        images[nomTaille] = fichier;
      }
      // Dates d'ajout étalées : les plus récentes portent la pastille « Nouveau » quelques jours.
      const jour = new Date(Date.UTC(2026, 10, 27 - ((i * 3) % 40)));
      oeuvres.push({
        id,
        titre,
        ajoutee_le: jour.toISOString().slice(0, 10),
        largeur,
        hauteur,
        images,
      });
    }
    catalogue.salles.push({ id: salle.id, nom: salle.nom, oeuvres });
  }

  await writeFile(path.join(RACINE, 'catalogue.json'), `${JSON.stringify(catalogue, null, 2)}\n`);
  console.log(`Démo générée dans ${RACINE}`);
}

await main();
