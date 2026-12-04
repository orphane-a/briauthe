// Synchro Google Drive → dossier des oeuvres (spec §5-6, ticket 7).
// Chaque sous-dossier du dossier racine devient une salle, chaque image une oeuvre.
// Incrémental : un fichier dont le md5 n'a pas changé n'est ni retéléchargé ni recalculé
// (manifeste « .manifeste.json » dans le dossier de sortie).
import { access, mkdir, readdir, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export const NOM_MANIFESTE = '.manifeste.json';
export const NOM_CATALOGUE = 'catalogue.json';

/** Variantes WEBP : côté le plus long en pixels et qualité. */
export const VARIANTES = {
  grand: { cote: 2048, qualite: 80 },
  moyen: { cote: 1024, qualite: 78 },
  mini: { cote: 256, qualite: 60 },
};

const EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif']);
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

/** Préfixe d'ordre « 01 - », « 2. », « 03_ » : sert au tri, jamais affiché. */
const PREFIXE_ORDRE = /^\s*\d+\s*[-–—_.)]\s*/;

const extension = (nom) => (/\.([^.]+)$/.exec(nom)?.[1] ?? '').toLowerCase();

/** Image acceptée (JPG, PNG, WEBP, HEIC) d'après son type ou son extension. */
export function estImageAcceptee(fichier) {
  return TYPES.has(String(fichier.mimeType ?? '').toLowerCase()) || EXTENSIONS.has(extension(fichier.name ?? ''));
}

export function estHeic(fichier) {
  return /^image\/hei[cf]$/i.test(fichier.mimeType ?? '') || ['heic', 'heif'].includes(extension(fichier.name ?? ''));
}

/** « 01 - Aquarelles » → « Aquarelles ». */
export function nomDeSalle(nomDossier) {
  const nom = String(nomDossier).replace(PREFIXE_ORDRE, '').trim();
  return nom || String(nomDossier).trim();
}

/** « Été à l'Île-d'Yeu » → « ete-a-l-ile-d-yeu ». */
export function identifiant(texte) {
  const id = String(texte)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return id || 'salle';
}

/** Titre : description Drive si elle existe, sinon nom du fichier sans extension, tirets et _ en espaces. */
export function titreDe(fichier) {
  const description = String(fichier.description ?? '').trim();
  if (description) return description;
  const sansExtension = String(fichier.name ?? '').replace(/\.[^.]+$/, '');
  return sansExtension.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Sans titre';
}

/** Date du jour à Paris, au format AAAA-MM-JJ. */
export function jourAParis(date) {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(date);
}

/** Horodatage ISO à l'heure de Paris : « 2026-12-14T06:00:00+01:00 ». */
export function horodatageParis(date) {
  const parties = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date).map((p) => [p.type, p.value]));
  const local = Date.UTC(parties.year, parties.month - 1, parties.day, parties.hour, parties.minute, parties.second);
  const decalage = Math.round((local - Math.floor(date.getTime() / 1000) * 1000) / 60000);
  const signe = decalage >= 0 ? '+' : '-';
  const h = String(Math.floor(Math.abs(decalage) / 60)).padStart(2, '0');
  const m = String(Math.abs(decalage) % 60).padStart(2, '0');
  return `${parties.year}-${parties.month}-${parties.day}T${parties.hour}:${parties.minute}:${parties.second}${signe}${h}:${m}`;
}

/** Résumé lisible d'une synchro, pour la page du run GitHub (GITHUB_STEP_SUMMARY). */
export function resumeMarkdown(resume) {
  const lignes = [
    '## Synchro Drive',
    '',
    `${resume.salles} salle(s), ${resume.oeuvres} oeuvre(s) en ligne.`,
    '',
    '| Ajoutées | Modifiées | Retirées | Inchangées |',
    '|---:|---:|---:|---:|',
    `| ${resume.ajoutees} | ${resume.modifiees} | ${resume.retirees} | ${resume.inchangees} |`,
  ];
  if (resume.ignorees?.length) {
    lignes.push('', `Fichiers ignorés (${resume.ignorees.length}) :`, ...resume.ignorees.map((f) => `- ${f}`));
  }
  return `${lignes.join('\n')}\n`;
}

/** Tri « naturel » : « 2 - B » avant « 10 - A ». */
const comparer = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' }).compare;

const cheminsImages = (salleId, fichierId) => Object.fromEntries(
  Object.entries(VARIANTES).map(([nom, { cote }]) => [nom, `${salleId}/${fichierId}-${cote}.webp`]),
);

/**
 * Convertit une image (HEIC compris) en variantes WEBP : rotation EXIF appliquée,
 * aucune métadonnée conservée (sharp n'en recopie aucune par défaut).
 * @returns {Promise<{largeur:number, hauteur:number, variantes:Record<string, Buffer>}>}
 */
export async function traiterImage(octets, { heic = false, convertirHeic } = {}) {
  let source = octets;
  if (heic) {
    const convertir = convertirHeic ?? (await import('heic-convert')).default;
    source = Buffer.from(await convertir({ buffer: octets, format: 'JPEG', quality: 0.95 }));
  }
  // rotate() sans argument applique l'orientation EXIF puis l'oublie.
  const { data, info } = await sharp(source, { failOn: 'none' }).rotate().toBuffer({ resolveWithObject: true });
  const variantes = {};
  for (const [nom, { cote, qualite }] of Object.entries(VARIANTES)) {
    variantes[nom] = await sharp(data)
      .resize(cote, cote, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: qualite })
      .toBuffer();
  }
  return { largeur: info.width, hauteur: info.height, variantes };
}

async function lireJson(chemin, parDefaut) {
  try {
    return JSON.parse(await readFile(chemin, 'utf8'));
  } catch (erreur) {
    if (erreur.code === 'ENOENT') return parDefaut;
    throw new Error(`${chemin} illisible : ${erreur.message}`);
  }
}

async function existe(chemin) {
  try {
    await access(chemin);
    return true;
  } catch {
    return false;
  }
}

async function supprimerImages(sortie, images) {
  await Promise.all(Object.values(images ?? {}).map((rel) => rm(path.join(sortie, rel), { force: true })));
}

/** Retire les dossiers de salle devenus vides. */
async function nettoyerDossiersVides(sortie) {
  for (const entree of await readdir(sortie, { withFileTypes: true })) {
    if (!entree.isDirectory()) continue;
    const dossier = path.join(sortie, entree.name);
    if ((await readdir(dossier)).length === 0) await rmdir(dossier);
  }
}

/**
 * Lance la synchro.
 * @param {object} options
 * @param {{listerDossiers:Function, listerFichiers:Function, telecharger:Function}} options.client
 * @param {string} options.dossierRacine identifiant du dossier Drive racine
 * @param {string} options.sortie dossier de sortie (ex. ./oeuvres)
 * @param {Date} [options.maintenant]
 * @param {(message:string)=>void} [options.journal]
 * @param {Function} [options.convertirHeic] pour les tests
 * @returns {Promise<{ajoutees:number, modifiees:number, retirees:number, inchangees:number, ignorees:string[], oeuvres:number, salles:number}>}
 */
export async function synchroniser({
  client, dossierRacine, sortie, maintenant = new Date(), journal = () => {}, convertirHeic,
}) {
  if (!dossierRacine) throw new Error('DRIVE_DOSSIER_RACINE est vide : renseigne-le dans .env ou dans les variables GitHub.');
  await mkdir(sortie, { recursive: true });
  const cheminManifeste = path.join(sortie, NOM_MANIFESTE);
  const ancien = (await lireJson(cheminManifeste, { fichiers: {} })).fichiers ?? {};
  const nouveau = {};
  const resume = { ajoutees: 0, modifiees: 0, retirees: 0, inchangees: 0, ignorees: [], oeuvres: 0, salles: 0 };
  const catalogue = { genere_le: horodatageParis(maintenant), salles: [] };

  const dossiers = [...(await client.listerDossiers(dossierRacine))].sort((a, b) => comparer(a.name, b.name));
  const idsPris = new Set();

  for (const dossier of dossiers) {
    const nom = nomDeSalle(dossier.name);
    let salleId = identifiant(nom);
    for (let n = 2; idsPris.has(salleId); n += 1) salleId = `${identifiant(nom)}-${n}`;
    idsPris.add(salleId);

    const fichiers = [...(await client.listerFichiers(dossier.id))].sort((a, b) => comparer(a.name, b.name));
    const oeuvres = [];

    for (const fichier of fichiers) {
      if (!estImageAcceptee(fichier)) {
        resume.ignorees.push(`${dossier.name}/${fichier.name}`);
        continue;
      }
      if (nouveau[fichier.id]) continue; // même fichier rangé dans deux salles : une seule fois
      const connu = ancien[fichier.id];
      const images = cheminsImages(salleId, fichier.id);
      const md5 = fichier.md5Checksum ?? null;
      let entree;

      const intact = connu && md5 && connu.md5 === md5
        && (await Promise.all(Object.values(connu.images).map((rel) => existe(path.join(sortie, rel))))).every(Boolean);

      if (intact) {
        // Rien à recalculer ; si l'image a changé de salle, on déplace ses fichiers.
        if (connu.salle !== salleId) {
          await mkdir(path.join(sortie, salleId), { recursive: true });
          for (const nomVariante of Object.keys(VARIANTES)) {
            await rename(path.join(sortie, connu.images[nomVariante]), path.join(sortie, images[nomVariante]));
          }
        }
        entree = { ...connu, salle: salleId, images };
        resume.inchangees += 1;
      } else {
        journal(`${connu ? 'Mise à jour' : 'Ajout'} : ${dossier.name}/${fichier.name}`);
        let resultat;
        try {
          const octets = await client.telecharger(fichier.id);
          resultat = await traiterImage(octets, { heic: estHeic(fichier), convertirHeic });
        } catch (erreur) {
          // Une image illisible ne bloque pas toute la galerie : on la saute et on le dit.
          journal(`Image illisible, ignorée : ${dossier.name}/${fichier.name} (${erreur.message})`);
          resume.ignorees.push(`${dossier.name}/${fichier.name}`);
          if (connu) await supprimerImages(sortie, connu.images);
          continue;
        }
        if (connu) await supprimerImages(sortie, connu.images);
        await mkdir(path.join(sortie, salleId), { recursive: true });
        for (const [nomVariante, octets] of Object.entries(resultat.variantes)) {
          await writeFile(path.join(sortie, images[nomVariante]), octets);
        }
        entree = {
          md5,
          salle: salleId,
          // La date d'ajout reste celle de la première apparition, même si l'image est retouchée.
          ajoutee_le: connu?.ajoutee_le ?? jourAParis(fichier.createdTime ? new Date(fichier.createdTime) : maintenant),
          largeur: resultat.largeur,
          hauteur: resultat.hauteur,
          images,
        };
        if (connu) resume.modifiees += 1;
        else resume.ajoutees += 1;
      }

      nouveau[fichier.id] = entree;
      oeuvres.push({
        id: fichier.id,
        titre: titreDe(fichier),
        ajoutee_le: entree.ajoutee_le,
        largeur: entree.largeur,
        hauteur: entree.hauteur,
        images: entree.images,
      });
    }

    if (oeuvres.length > 0) catalogue.salles.push({ id: salleId, nom, oeuvres });
  }

  // Images supprimées ou sorties du dossier racine dans Drive : retirées de la galerie.
  for (const [id, entree] of Object.entries(ancien)) {
    if (nouveau[id]) continue;
    journal(`Retrait : ${entree.images?.grand ?? id}`);
    await supprimerImages(sortie, entree.images);
    resume.retirees += 1;
  }
  await nettoyerDossiersVides(sortie);

  await writeFile(path.join(sortie, NOM_CATALOGUE), `${JSON.stringify(catalogue, null, 2)}\n`);
  await writeFile(cheminManifeste, `${JSON.stringify({ fichiers: nouveau }, null, 2)}\n`);

  resume.salles = catalogue.salles.length;
  resume.oeuvres = catalogue.salles.reduce((total, s) => total + s.oeuvres.length, 0);
  return resume;
}
