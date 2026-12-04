import { describe, expect, it, vi } from 'vitest';
import { chargerCatalogue, dateLisible, estNouvelle, normaliser, veutDemo } from './catalogue.js';

const oeuvre = (id, extra = {}) => ({
  id,
  titre: `Oeuvre ${id}`,
  ajoutee_le: '2026-12-10',
  largeur: 3000,
  hauteur: 2000,
  images: { grand: `s/${id}-2048.webp`, moyen: `s/${id}-1024.webp`, mini: `s/${id}-256.webp` },
  ...extra,
});
const brut = { genere_le: '2026-12-14T06:00:00+01:00', salles: [{ id: 's', nom: 'Salle', oeuvres: [oeuvre('a')] }] };

const reponse = (corps, ok = true) => ({ ok, status: ok ? 200 : 404, json: async () => corps });

describe('veutDemo', () => {
  it('lit ?catalogue=demo', () => {
    expect(veutDemo('?catalogue=demo')).toBe(true);
    expect(veutDemo('?catalogue=autre')).toBe(false);
    expect(veutDemo('')).toBe(false);
  });
});

describe('estNouvelle', () => {
  const maintenant = new Date('2026-12-20T10:00:00');
  it('vrai moins de 14 jours après l’ajout', () => {
    expect(estNouvelle('2026-12-20', maintenant)).toBe(true);
    expect(estNouvelle('2026-12-07', maintenant)).toBe(true);
  });
  it('faux à partir de 14 jours, ou si la date manque', () => {
    expect(estNouvelle('2026-12-06', maintenant)).toBe(false);
    expect(estNouvelle(null, maintenant)).toBe(false);
    expect(estNouvelle('n’importe quoi', maintenant)).toBe(false);
  });
});

describe('dateLisible', () => {
  it('écrit la date en français', () => {
    expect(dateLisible('2026-12-10')).toBe('10 décembre 2026');
  });
});

describe('normaliser', () => {
  it('rend les chemins d’images absolus', () => {
    const c = normaliser(brut, '/oeuvres/');
    expect(c.salles[0].oeuvres[0].images.mini).toBe('/oeuvres/s/a-256.webp');
  });

  it('écarte les oeuvres incomplètes et les salles vides', () => {
    const c = normaliser({
      salles: [
        { id: 'vide', nom: 'Vide', oeuvres: [] },
        { id: 's', nom: 'S', oeuvres: [oeuvre('a'), { id: 'b' }, oeuvre('c', { titre: '  ' })] },
      ],
    }, '/');
    expect(c.salles.map((s) => s.id)).toEqual(['s']);
    expect(c.salles[0].oeuvres.map((o) => o.id)).toEqual(['a', 'c']);
    expect(c.salles[0].oeuvres[1].titre).toBe('Sans titre');
  });

  it('refuse un catalogue sans aucune oeuvre', () => {
    expect(() => normaliser({ salles: [] }, '/')).toThrow();
    expect(() => normaliser(null, '/')).toThrow();
  });
});

describe('chargerCatalogue', () => {
  it('lit /oeuvres/catalogue.json par défaut', async () => {
    const chercher = vi.fn(async () => reponse(brut));
    const c = await chargerCatalogue('', chercher);
    expect(chercher).toHaveBeenCalledWith('/oeuvres/catalogue.json', expect.anything());
    expect(c.demo).toBe(false);
  });

  it('se replie sur la démo si le vrai catalogue est absent', async () => {
    const chercher = vi.fn(async (url) => (url.startsWith('/oeuvres/') ? reponse(null, false) : reponse(brut)));
    const c = await chargerCatalogue('', chercher);
    expect(c.demo).toBe(true);
    expect(c.salles[0].oeuvres[0].images.mini).toBe('/demo/s/a-256.webp');
  });

  it('va directement à la démo avec ?catalogue=demo', async () => {
    const chercher = vi.fn(async () => reponse(brut));
    await chargerCatalogue('?catalogue=demo', chercher);
    expect(chercher).toHaveBeenCalledTimes(1);
    expect(chercher).toHaveBeenCalledWith('/demo/catalogue.json', expect.anything());
  });
});

describe('présentation d’une salle', () => {
  it('garde le texte de l’artiste, vide tant qu’il n’est pas rédigé', () => {
    const avec = normaliser({ salles: [{ id: 's', nom: 'Salle', presentation: '  Un thème.  ', oeuvres: [oeuvre('a')] }] }, '/oeuvres/');
    expect(avec.salles[0].presentation).toBe('Un thème.');
    expect(normaliser(brut, '/oeuvres/').salles[0].presentation).toBe('');
  });
});
