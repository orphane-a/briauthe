// Synchro Google Drive → catalogue et images de la galerie (ticket 7).
// Usage : node outils/synchro-drive.mjs --sortie ./oeuvres
// Lit GOOGLE_COMPTE_SERVICE_JSON et DRIVE_DOSSIER_RACINE dans l'environnement
// (secrets GitHub) ou, en local, dans le fichier .env à la racine du dépôt.
import { existsSync } from 'node:fs';
import { appendFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { creerClientDrive, lireCleCompteService } from './client-drive.mjs';
import { resumeMarkdown, synchroniser } from './synchro.mjs';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

async function main() {
  const { values } = parseArgs({ options: { sortie: { type: 'string', default: './oeuvres' } } });
  const fichierEnv = path.join(RACINE, '.env');
  if (existsSync(fichierEnv)) process.loadEnvFile(fichierEnv);

  const cle = await lireCleCompteService(
    process.env.GOOGLE_COMPTE_SERVICE_JSON,
    (chemin) => readFile(path.resolve(RACINE, chemin), 'utf8'),
  );
  const sortie = path.resolve(values.sortie);
  console.log(`Synchro du Drive avec le compte ${cle.client_email} vers ${sortie}`);

  const resume = await synchroniser({
    client: creerClientDrive(cle),
    dossierRacine: process.env.DRIVE_DOSSIER_RACINE?.trim(),
    sortie,
    journal: (message) => console.log(`  ${message}`),
  });

  console.log(`Terminé : ${resume.salles} salle(s), ${resume.oeuvres} oeuvre(s).`);
  console.log(`  ajoutées ${resume.ajoutees}, modifiées ${resume.modifiees}, retirées ${resume.retirees}, inchangées ${resume.inchangees}`);
  if (resume.ignorees.length > 0) console.log(`  fichiers ignorés : ${resume.ignorees.join(', ')}`);
  if (resume.salles === 0) {
    throw new Error('Aucune salle trouvée : le dossier racine a-t-il des sous-dossiers avec des images, et est-il partagé avec le compte de service ?');
  }
  // Dans une GitHub Action : résumé affiché sur la page du run.
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, resumeMarkdown(resume));
  return resume;
}

try {
  await main();
} catch (erreur) {
  const detail = erreur?.response?.data?.error?.message ?? erreur.message;
  console.error(`La synchro a échoué : ${detail}`);
  process.exitCode = 1;
}
