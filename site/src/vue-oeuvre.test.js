import { describe, expect, it } from 'vitest';
import { gesteBalayage, indexVoisin } from './vue-oeuvre.js';

describe('indexVoisin', () => {
  it('passe à la suivante et à la précédente', () => {
    expect(indexVoisin(2, 6, 1)).toBe(3);
    expect(indexVoisin(2, 6, -1)).toBe(1);
  });

  it('boucle aux deux bouts', () => {
    expect(indexVoisin(5, 6, 1)).toBe(0);
    expect(indexVoisin(0, 6, -1)).toBe(5);
  });

  it('ne plante pas sur une liste vide', () => {
    expect(indexVoisin(0, 0, 1)).toBe(0);
  });
});

describe('gesteBalayage', () => {
  it('ferme quand on glisse vers le bas', () => {
    expect(gesteBalayage(10, 120)).toBe('fermer');
  });

  it('change d’oeuvre en glissant de côté', () => {
    expect(gesteBalayage(-120, 10)).toBe('suivant');
    expect(gesteBalayage(120, 10)).toBe('precedent');
  });

  it('ignore les petits mouvements et le glisser vers le haut', () => {
    expect(gesteBalayage(10, 20)).toBeNull();
    expect(gesteBalayage(0, -150)).toBeNull();
  });
});
