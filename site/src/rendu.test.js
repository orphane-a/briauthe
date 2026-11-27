import { describe, expect, it } from 'vitest';
import { COULEURS, ratioPixels } from './rendu.js';

describe('ratioPixels', () => {
  it("garde le ratio de l'écran jusqu'à 2", () => {
    expect(ratioPixels(1)).toBe(1);
    expect(ratioPixels(1.5)).toBe(1.5);
    expect(ratioPixels(2)).toBe(2);
  });

  it('plafonne à 2 sur les écrans très denses', () => {
    expect(ratioPixels(3)).toBe(2);
  });

  it('revient à 1 si la valeur est absente ou absurde', () => {
    expect(ratioPixels(undefined)).toBe(1);
    expect(ratioPixels(0)).toBe(1);
    expect(ratioPixels('abc')).toBe(1);
  });
});

describe('COULEURS', () => {
  it('reprend les couleurs de la marque', () => {
    expect(COULEURS.anthracite).toBe(0x2b2d31);
    expect(COULEURS.creme).toBe(0xf4f1ec);
    expect(COULEURS.grisClair).toBe(0xd9dbde);
    expect(COULEURS.bordeaux).toBe(0x6d1a2b);
  });
});

describe('reglagesRendu', () => {
  it('téléphone : moyen, sans ombres, ratio ≤ 2', async () => {
    const { reglagesRendu } = await import('./rendu.js');
    const r = reglagesRendu(true, 3);
    expect(r).toMatchObject({ taille: 'moyen', ombres: false, ratioMax: 2, antialias: false, anisotropieMax: 2, fpsCible: 30 });
  });

  it('ordinateur : grand, anticrénelage', async () => {
    const { reglagesRendu } = await import('./rendu.js');
    expect(reglagesRendu(false, 1)).toMatchObject({ taille: 'grand', ombres: false, ratioMax: 1, antialias: true });
  });
});

describe('AjusteurRatio', () => {
  it("baisse d'un palier quand la cadence reste trop basse, sans jamais remonter", async () => {
    const { AjusteurRatio } = await import('./rendu.js');
    const a = new AjusteurRatio(2, { fpsCible: 30, fenetre: 1 });
    let change = null;
    for (let i = 0; i < 20 && change === null; i += 1) change = a.mesurer(1 / 15); // 15 i/s
    expect(change).toBe(1.5);
    for (let i = 0; i < 120; i += 1) a.mesurer(1 / 60); // ça va mieux : on garde 1.5
    expect(a.ratio).toBe(1.5);
  });

  it('garde la résolution quand tout va bien et ignore les pauses', async () => {
    const { AjusteurRatio } = await import('./rendu.js');
    const a = new AjusteurRatio(2, { fpsCible: 30, fenetre: 1 });
    for (let i = 0; i < 200; i += 1) expect(a.mesurer(1 / 40)).toBeNull();
    expect(a.mesurer(3)).toBeNull();
    expect(a.ratio).toBe(2);
  });

  it("s'arrête au dernier palier", async () => {
    const { AjusteurRatio } = await import('./rendu.js');
    const a = new AjusteurRatio(1.25, { fpsCible: 30, fenetre: 0.5 });
    for (let i = 0; i < 100; i += 1) a.mesurer(0.2);
    expect(a.ratio).toBe(1);
  });
});
