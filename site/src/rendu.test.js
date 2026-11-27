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
