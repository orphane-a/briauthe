import { describe, expect, it, vi } from 'vitest';
import { Images, prochainsEnvois } from './images.js';

/** Faux chargeur : on termine les téléchargements à la main. */
function fauxChargeur() {
  const enAttente = new Map();
  return {
    enAttente,
    load(url, ok) { enAttente.set(url, () => ok({ url, dispose: vi.fn() })); },
    finir(url) { const f = enAttente.get(url); enAttente.delete(url); f(); },
  };
}

const attendre = () => new Promise((r) => { setTimeout(r, 0); });

describe('Images', () => {
  it('libère la mémoire des textures de la salle quittée', async () => {
    const images = new Images('moyen');
    const chargeur = fauxChargeur();
    images.chargeur = chargeur;
    const p = images.texture('a.webp');
    chargeur.finir('a.webp');
    const t = await p;
    images.liberer();
    await attendre();
    expect(t.dispose).toHaveBeenCalled();
    expect(images.cache.size).toBe(0);
  });

  it('garde les textures demandées', async () => {
    const images = new Images('moyen');
    const chargeur = fauxChargeur();
    images.chargeur = chargeur;
    const p = images.texture('garde.webp');
    chargeur.finir('garde.webp');
    const t = await p;
    images.liberer(new Set(['garde.webp']));
    await attendre();
    expect(t.dispose).not.toHaveBeenCalled();
    expect(images.cache.has('garde.webp')).toBe(true);
  });

  it("n'abandonne pas un téléchargement en file d'attente qu'on garde", async () => {
    const images = new Images('moyen');
    const chargeur = fauxChargeur();
    images.chargeur = chargeur;
    const urls = ['1', '2', '3', '4', '5', '6'].map((n) => `${n}.webp`);
    const promesses = urls.map((u) => images.texture(u));
    expect(chargeur.enAttente.size).toBe(4); // au plus 4 en parallèle
    images.liberer(new Set(['1.webp', '6.webp']));
    expect(images.file.map((a) => a.url)).toEqual(['6.webp']);
    for (const u of ['1.webp', '2.webp', '3.webp', '4.webp']) chargeur.finir(u);
    expect(chargeur.enAttente.has('6.webp')).toBe(true); // lancé dès qu'une place se libère
    chargeur.finir('6.webp');
    await expect(promesses[5]).resolves.toMatchObject({ url: '6.webp' });
  });
});

describe('prochainsEnvois : textures envoyées à la carte graphique sans figer l’image', () => {
  it('envoie au moins une texture par image, même au-delà du budget', () => {
    const file = ['a', 'b', 'c'];
    expect(prochainsEnvois(file, () => 99)).toEqual(['a']);
    expect(file).toEqual(['b', 'c']);
  });
  it('continue tant que le budget de l’image le permet', () => {
    const file = ['a', 'b', 'c', 'd'];
    let temps = 0;
    expect(prochainsEnvois(file, () => { temps += 1.5; return temps; }, 4)).toEqual(['a', 'b', 'c']);
    expect(file).toEqual(['d']);
  });
  it('ne fait rien quand la file est vide', () => {
    expect(prochainsEnvois([], () => 0)).toEqual([]);
  });
});
