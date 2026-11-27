import { describe, expect, it, vi } from 'vitest';
import { envelopperDrive, lireCleCompteService } from './client-drive.mjs';

describe('envelopperDrive', () => {
  it('suit la pagination et filtre dossiers / fichiers non supprimés', async () => {
    const list = vi.fn()
      .mockResolvedValueOnce({ data: { files: [{ id: 'a' }], nextPageToken: 'p2' } })
      .mockResolvedValueOnce({ data: { files: [{ id: 'b' }] } });
    const client = envelopperDrive({ files: { list } });

    expect(await client.listerDossiers('rac')).toEqual([{ id: 'a' }, { id: 'b' }]);
    expect(list).toHaveBeenCalledTimes(2);
    const [premier, second] = list.mock.calls.map(([p]) => p);
    expect(premier.q).toBe("'rac' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false");
    expect(premier).toMatchObject({ supportsAllDrives: true, includeItemsFromAllDrives: true, pageToken: undefined });
    expect(second.pageToken).toBe('p2');
  });

  it('demande md5, description et date de création pour les fichiers', async () => {
    const list = vi.fn().mockResolvedValue({ data: {} });
    await envelopperDrive({ files: { list } }).listerFichiers("d'1");
    const [{ q, fields }] = list.mock.calls[0];
    expect(q).toBe("'d\\'1' in parents and mimeType != 'application/vnd.google-apps.folder' and trashed = false");
    expect(fields).toContain('md5Checksum');
    expect(fields).toContain('description');
    expect(fields).toContain('createdTime');
  });

  it('télécharge le contenu brut', async () => {
    const get = vi.fn().mockResolvedValue({ data: new Uint8Array([1, 2, 3]).buffer });
    const octets = await envelopperDrive({ files: { get } }).telecharger('f1');
    expect([...octets]).toEqual([1, 2, 3]);
    expect(get).toHaveBeenCalledWith(
      { fileId: 'f1', alt: 'media', supportsAllDrives: true },
      { responseType: 'arraybuffer' },
    );
  });
});

describe('lireCleCompteService', () => {
  const cle = { client_email: 'robot@projet.iam.gserviceaccount.com', private_key: 'k' };

  it('accepte le JSON directement ou un chemin de fichier', async () => {
    expect(await lireCleCompteService(JSON.stringify(cle))).toEqual(cle);
    const lire = vi.fn(async () => JSON.stringify(cle));
    expect(await lireCleCompteService('../cle.json', lire)).toEqual(cle);
    expect(lire).toHaveBeenCalledWith('../cle.json');
  });

  it('refuse une clé absente ou incomplète avec un message clair', async () => {
    await expect(lireCleCompteService(undefined)).rejects.toThrow(/GOOGLE_COMPTE_SERVICE_JSON est vide/);
    await expect(lireCleCompteService('{pas du json')).rejects.toThrow(/JSON/);
    await expect(lireCleCompteService('{"client_email":"x"}')).rejects.toThrow(/private_key/);
  });
});
