// Accès à Google Drive par un compte de service, réduit aux trois opérations dont la synchro a besoin.
// La synchro ne parle qu'à cette interface : les tests lui passent un faux client.
import { drive as creerDrive, auth } from '@googleapis/drive';

export const TYPE_DOSSIER = 'application/vnd.google-apps.folder';

const CHAMPS_FICHIER = 'id,name,mimeType,md5Checksum,description,createdTime,imageMediaMetadata(width,height,rotation)';

/**
 * Lit la clé du compte de service : soit le JSON lui-même (secret GitHub),
 * soit le chemin d'un fichier .json (pratique en local).
 */
export async function lireCleCompteService(valeur, lireFichier) {
  const texte = String(valeur ?? '').trim();
  if (!texte) throw new Error('GOOGLE_COMPTE_SERVICE_JSON est vide : renseigne-le dans .env ou dans les secrets GitHub.');
  const json = texte.startsWith('{') ? texte : await lireFichier(texte);
  let cle;
  try {
    cle = JSON.parse(json);
  } catch {
    throw new Error('GOOGLE_COMPTE_SERVICE_JSON n’est pas un JSON lisible.');
  }
  if (!cle.client_email || !cle.private_key) {
    throw new Error('La clé du compte de service doit contenir client_email et private_key.');
  }
  return cle;
}

/**
 * Enveloppe un client googleapis (drive v3) : liste paginée, Drive partagés acceptés.
 * @param {object} drive client renvoyé par drive({ version: 'v3', auth })
 */
export function envelopperDrive(drive) {
  async function lister(q, fields) {
    const resultats = [];
    let pageToken;
    do {
      const { data } = await drive.files.list({
        q,
        fields: `nextPageToken,files(${fields})`,
        pageSize: 1000,
        orderBy: 'name',
        pageToken,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      });
      resultats.push(...(data.files ?? []));
      pageToken = data.nextPageToken ?? undefined;
    } while (pageToken);
    return resultats;
  }
  const echapper = (id) => String(id).replace(/[\\']/g, '\\$&');

  return {
    /** Sous-dossiers directs (non supprimés). */
    listerDossiers: (parentId) => lister(
      `'${echapper(parentId)}' in parents and mimeType = '${TYPE_DOSSIER}' and trashed = false`,
      'id,name',
    ),
    /** Fichiers directs (non supprimés), dossiers exclus. */
    listerFichiers: (parentId) => lister(
      `'${echapper(parentId)}' in parents and mimeType != '${TYPE_DOSSIER}' and trashed = false`,
      CHAMPS_FICHIER,
    ),
    /** Contenu brut d'un fichier. */
    async telecharger(fileId) {
      const { data } = await drive.files.get(
        { fileId, alt: 'media', supportsAllDrives: true },
        { responseType: 'arraybuffer' },
      );
      return Buffer.from(data);
    },
  };
}

/** Client Drive authentifié en lecture seule avec la clé du compte de service. */
export function creerClientDrive(cle) {
  const client = new auth.GoogleAuth({
    credentials: { client_email: cle.client_email, private_key: cle.private_key },
    scopes: ['https://www.googleapis.com/auth/drive.readonly'],
  });
  return envelopperDrive(creerDrive({ version: 'v3', auth: client }));
}
