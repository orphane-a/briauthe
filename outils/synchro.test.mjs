import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  estImageAcceptee, horodatageParis, identifiant, nomDeSalle, synchroniser, titreDe,
} from './synchro.mjs';

const image = (largeur, hauteur, options = {}) => {
  let s = sharp({ create: { width: largeur, height: hauteur, channels: 3, background: '#6D1A2B' } });
  if (options.exif) s = s.withExif(options.exif);
  if (options.orientation) s = s.withMetadata({ orientation: options.orientation });
  return s.jpeg().toBuffer();
};

/** Faux Drive : { dossiers: [{id, name, fichiers: [...]}] }, contenus par identifiant. */
function fauxDrive() {
  const etat = { dossiers: [], contenus: new Map() };
  const client = {
    listerDossiers: vi.fn(async (parent) => (parent === 'racine' ? etat.dossiers.map(({ id, name }) => ({ id, name })) : [])),
    listerFichiers: vi.fn(async (parent) => etat.dossiers.find((d) => d.id === parent)?.fichiers ?? []),
    telecharger: vi.fn(async (id) => {
      if (!etat.contenus.has(id)) throw new Error(`inconnu : ${id}`);
      return etat.contenus.get(id);
    }),
  };
  const ajouter = (dossierId, fichier, contenu) => {
    etat.dossiers.find((d) => d.id === dossierId).fichiers.push(fichier);
    if (contenu) etat.contenus.set(fichier.id, contenu);
  };
  return { etat, client, ajouter };
}

const fichierImage = (id, name, md5, extra = {}) => ({
  id, name, mimeType: 'image/jpeg', md5Checksum: md5, createdTime: '2026-12-10T09:00:00Z', ...extra,
});

let sortie;
const maintenant = new Date('2026-12-14T05:00:00Z');
const lancer = (client, extra = {}) => synchroniser({ client, dossierRacine: 'racine', sortie, maintenant, ...extra });
const lireCatalogue = async () => JSON.parse(await readFile(path.join(sortie, 'catalogue.json'), 'utf8'));
// Lecture en mémoire : sous Windows, sharp garderait le fichier ouvert et bloquerait le nettoyage.
const meta = async (rel) => sharp(await readFile(path.join(sortie, rel))).metadata();
const existe = (rel) => stat(path.join(sortie, rel)).then(() => true, () => false);

beforeEach(async () => {
  sortie = await mkdtemp(path.join(tmpdir(), 'briauthe-synchro-'));
});
afterEach(async () => {
  await rm(sortie, { recursive: true, force: true });
});

describe('règles de nommage', () => {
  it('retire le préfixe d’ordre du nom de salle', () => {
    expect(nomDeSalle('01 - Aquarelles')).toBe('Aquarelles');
    expect(nomDeSalle('2. Huiles')).toBe('Huiles');
    expect(nomDeSalle('Croquis')).toBe('Croquis');
    expect(nomDeSalle('2026')).toBe('2026');
  });

  it('fabrique un identifiant d’adresse sans accent', () => {
    expect(identifiant('Été à l’Île-d’Yeu')).toBe('ete-a-l-ile-d-yeu');
    expect(identifiant('Paysages imaginaires')).toBe('paysages-imaginaires');
  });

  it('prend la description Drive comme titre, sinon le nom du fichier', () => {
    expect(titreDe({ name: 'le_port-au-matin.jpg', description: '  Le port au matin ' })).toBe('Le port au matin');
    expect(titreDe({ name: 'le_port-au-matin.jpg' })).toBe('le port au matin');
    expect(titreDe({ name: 'IMG__0042.HEIC', description: '' })).toBe('IMG 0042');
  });

  it('accepte JPG, PNG, WEBP et HEIC, rien d’autre', () => {
    expect(estImageAcceptee({ name: 'a.jpg', mimeType: 'image/jpeg' })).toBe(true);
    expect(estImageAcceptee({ name: 'a.HEIC', mimeType: 'application/octet-stream' })).toBe(true);
    expect(estImageAcceptee({ name: 'a.png', mimeType: 'image/png' })).toBe(true);
    expect(estImageAcceptee({ name: 'notes.pdf', mimeType: 'application/pdf' })).toBe(false);
    expect(estImageAcceptee({ name: 'film.mp4', mimeType: 'video/mp4' })).toBe(false);
    expect(estImageAcceptee({ name: 'a.gif', mimeType: 'image/gif' })).toBe(false);
  });

  it('date le catalogue à l’heure de Paris', () => {
    expect(horodatageParis(new Date('2026-12-14T05:00:00Z'))).toBe('2026-12-14T06:00:00+01:00');
    expect(horodatageParis(new Date('2026-07-01T10:30:00Z'))).toBe('2026-07-01T12:30:00+02:00');
  });
});

describe('synchroniser', () => {
  it('produit le catalogue et les trois variantes WEBP, salles dans l’ordre des préfixes', async () => {
    const { etat, client, ajouter } = fauxDrive();
    etat.dossiers.push({ id: 'd2', name: '10 - Huiles', fichiers: [] }, { id: 'd1', name: '2 - Aquarelles', fichiers: [] });
    ajouter('d1', fichierImage('a1', 'le-port.jpg', 'm1', { description: 'Le port au matin' }), await image(3000, 2000));
    ajouter('d2', fichierImage('h1', 'falaise.jpg', 'm2'), await image(800, 1200));

    const resume = await lancer(client);

    expect(resume).toMatchObject({ ajoutees: 2, modifiees: 0, retirees: 0, salles: 2, oeuvres: 2 });
    const catalogue = await lireCatalogue();
    expect(catalogue.genere_le).toBe('2026-12-14T06:00:00+01:00');
    expect(catalogue.salles.map((s) => [s.id, s.nom])).toEqual([['aquarelles', 'Aquarelles'], ['huiles', 'Huiles']]);
    expect(catalogue.salles[0].oeuvres[0]).toEqual({
      id: 'a1',
      titre: 'Le port au matin',
      ajoutee_le: '2026-12-10',
      largeur: 3000,
      hauteur: 2000,
      images: { grand: 'aquarelles/a1-2048.webp', moyen: 'aquarelles/a1-1024.webp', mini: 'aquarelles/a1-256.webp' },
    });
    const grand = await meta('aquarelles/a1-2048.webp');
    expect([grand.format, grand.width, grand.height]).toEqual(['webp', 2048, 1365]);
    const mini = await meta('aquarelles/a1-256.webp');
    expect(mini.width).toBe(256);
    // Une petite image n'est jamais agrandie.
    const petite = await meta('huiles/h1-2048.webp');
    expect([petite.width, petite.height]).toEqual([800, 1200]);
  });

  it('applique la rotation EXIF et supprime les métadonnées (GPS compris)', async () => {
    const { etat, client, ajouter } = fauxDrive();
    etat.dossiers.push({ id: 'd1', name: 'Photos', fichiers: [] });
    const avecExif = await image(600, 400, {
      orientation: 6,
      exif: { IFD0: { Artist: 'Quelqu’un' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '48/1 51/1 0/1' } },
    });
    expect((await sharp(avecExif).metadata()).exif).toBeDefined();
    ajouter('d1', fichierImage('p1', 'photo.jpg', 'm1'), avecExif);

    await lancer(client);

    const oeuvre = (await lireCatalogue()).salles[0].oeuvres[0];
    expect([oeuvre.largeur, oeuvre.hauteur]).toEqual([400, 600]);
    for (const taille of ['2048', '1024', '256']) {
      const m = await meta(`photos/p1-${taille}.webp`);
      expect(m.exif).toBeUndefined();
      expect(m.xmp).toBeUndefined();
      expect(m.icc).toBeUndefined();
      expect(m.orientation ?? 1).toBe(1);
      expect(m.height).toBeGreaterThan(m.width);
    }
  });

  it('ne retélécharge pas un fichier inchangé (même md5)', async () => {
    const { etat, client, ajouter } = fauxDrive();
    etat.dossiers.push({ id: 'd1', name: 'Aquarelles', fichiers: [] });
    ajouter('d1', fichierImage('a1', 'a.jpg', 'm1'), await image(400, 300));
    await lancer(client);
    const avant = (await stat(path.join(sortie, 'aquarelles/a1-2048.webp'))).mtimeMs;

    client.telecharger.mockClear();
    const resume = await lancer(client, { maintenant: new Date('2026-12-21T05:00:00Z') });

    expect(client.telecharger).not.toHaveBeenCalled();
    expect(resume).toMatchObject({ ajoutees: 0, modifiees: 0, retirees: 0, inchangees: 1 });
    expect((await stat(path.join(sortie, 'aquarelles/a1-2048.webp'))).mtimeMs).toBe(avant);
    const manifeste = JSON.parse(await readFile(path.join(sortie, '.manifeste.json'), 'utf8'));
    expect(manifeste.fichiers.a1).toMatchObject({ md5: 'm1', salle: 'aquarelles' });
  });

  it('recalcule un fichier modifié en gardant sa date d’ajout', async () => {
    const { etat, client, ajouter } = fauxDrive();
    etat.dossiers.push({ id: 'd1', name: 'Aquarelles', fichiers: [] });
    ajouter('d1', fichierImage('a1', 'a.jpg', 'm1'), await image(400, 300));
    await lancer(client);

    etat.dossiers[0].fichiers[0] = fichierImage('a1', 'a.jpg', 'm2', { createdTime: '2026-12-20T09:00:00Z' });
    etat.contenus.set('a1', await image(300, 900));
    client.telecharger.mockClear();
    const resume = await lancer(client);

    expect(client.telecharger).toHaveBeenCalledTimes(1);
    expect(resume).toMatchObject({ ajoutees: 0, modifiees: 1, retirees: 0 });
    const oeuvre = (await lireCatalogue()).salles[0].oeuvres[0];
    expect(oeuvre).toMatchObject({ largeur: 300, hauteur: 900, ajoutee_le: '2026-12-10' });
  });

  it('met à jour le titre sans retélécharger quand seule la description change', async () => {
    const { etat, client, ajouter } = fauxDrive();
    etat.dossiers.push({ id: 'd1', name: 'Aquarelles', fichiers: [] });
    ajouter('d1', fichierImage('a1', 'a.jpg', 'm1'), await image(400, 300));
    await lancer(client);

    etat.dossiers[0].fichiers[0].description = 'Nouveau titre';
    client.telecharger.mockClear();
    await lancer(client);

    expect(client.telecharger).not.toHaveBeenCalled();
    expect((await lireCatalogue()).salles[0].oeuvres[0].titre).toBe('Nouveau titre');
  });

  it('retire une image supprimée et ses fichiers, et la salle devenue vide', async () => {
    const { etat, client, ajouter } = fauxDrive();
    etat.dossiers.push({ id: 'd1', name: 'Aquarelles', fichiers: [] }, { id: 'd2', name: 'Huiles', fichiers: [] });
    ajouter('d1', fichierImage('a1', 'a.jpg', 'm1'), await image(400, 300));
    ajouter('d2', fichierImage('h1', 'h.jpg', 'm2'), await image(400, 300));
    await lancer(client);

    etat.dossiers[1].fichiers = [];
    const resume = await lancer(client);

    expect(resume).toMatchObject({ retirees: 1, salles: 1, oeuvres: 1 });
    expect((await lireCatalogue()).salles.map((s) => s.id)).toEqual(['aquarelles']);
    expect(await existe('huiles/h1-2048.webp')).toBe(false);
    expect(await readdir(sortie)).not.toContain('huiles');
    const manifeste = JSON.parse(await readFile(path.join(sortie, '.manifeste.json'), 'utf8'));
    expect(Object.keys(manifeste.fichiers)).toEqual(['a1']);
  });

  it('déplace les fichiers d’une image changée de salle sans la recalculer', async () => {
    const { etat, client, ajouter } = fauxDrive();
    etat.dossiers.push({ id: 'd1', name: 'Aquarelles', fichiers: [] }, { id: 'd2', name: 'Huiles', fichiers: [] });
    ajouter('d1', fichierImage('a1', 'a.jpg', 'm1'), await image(400, 300));
    await lancer(client);

    etat.dossiers[1].fichiers.push(etat.dossiers[0].fichiers.pop());
    client.telecharger.mockClear();
    await lancer(client);

    expect(client.telecharger).not.toHaveBeenCalled();
    expect((await lireCatalogue()).salles[0].oeuvres[0].images.grand).toBe('huiles/a1-2048.webp');
    expect(await existe('huiles/a1-256.webp')).toBe(true);
    expect(await existe('aquarelles/a1-256.webp')).toBe(false);
  });

  it('ignore sans erreur les fichiers qui ne sont pas des images, ni illisibles', async () => {
    const { etat, client, ajouter } = fauxDrive();
    etat.dossiers.push({ id: 'd1', name: 'Aquarelles', fichiers: [] });
    ajouter('d1', fichierImage('a1', 'a.jpg', 'm1'), await image(400, 300));
    ajouter('d1', { id: 'n1', name: 'notes.pdf', mimeType: 'application/pdf', md5Checksum: 'x' });
    ajouter('d1', { id: 'g1', name: 'Liste', mimeType: 'application/vnd.google-apps.document' });
    ajouter('d1', fichierImage('c1', 'casse.jpg', 'm3'), Buffer.from('pas une image'));

    const resume = await lancer(client);

    expect(client.telecharger).not.toHaveBeenCalledWith('n1');
    expect(client.telecharger).not.toHaveBeenCalledWith('g1');
    expect([...resume.ignorees].sort()).toEqual(['Aquarelles/Liste', 'Aquarelles/casse.jpg', 'Aquarelles/notes.pdf']);
    expect((await lireCatalogue()).salles[0].oeuvres.map((o) => o.id)).toEqual(['a1']);
  });

  it('convertit les HEIC avant de produire les variantes', async () => {
    const { etat, client, ajouter } = fauxDrive();
    etat.dossiers.push({ id: 'd1', name: 'Photos', fichiers: [] });
    ajouter('d1', fichierImage('h1', 'IMG_0001.HEIC', 'm1', { mimeType: 'image/heif' }), Buffer.from('heic'));
    const jpeg = await image(500, 250);
    const convertirHeic = vi.fn(async () => jpeg);

    await lancer(client, { convertirHeic });

    expect(convertirHeic).toHaveBeenCalledWith(expect.objectContaining({ format: 'JPEG' }));
    expect((await lireCatalogue()).salles[0].oeuvres[0]).toMatchObject({ titre: 'IMG 0001', largeur: 500, hauteur: 250 });
  });

  it('échoue sans dossier racine, et sur une erreur Drive', async () => {
    const { client } = fauxDrive();
    await expect(synchroniser({ client, dossierRacine: '', sortie })).rejects.toThrow(/DRIVE_DOSSIER_RACINE/);
    client.listerDossiers.mockRejectedValueOnce(new Error('403 interdit'));
    await expect(lancer(client)).rejects.toThrow('403 interdit');
  });
});
