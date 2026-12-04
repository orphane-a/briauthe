import { describe, expect, it } from 'vitest';
import { POSE_HALL, poseDeLaPiece, poseSalle, rangAlphabetique, urlSilhouette, urlVisage } from './personnage.js';

describe('poseSalle', () => {
  it('donne les poses avec peinture dans l’ordre prévu, puis recommence', () => {
    expect([0, 1, 2, 3, 4, 5].map(poseSalle)).toEqual([8, 9, 7, 2, 3, 6]);
    expect(poseSalle(6)).toBe(8);
    expect(poseSalle(7)).toBe(9);
  });
});

describe('rangAlphabetique', () => {
  const salles = [{ nom: 'Fête' }, { nom: 'Bleu' }, { nom: 'Émotions' }];
  it('classe sans tenir compte des accents ni des majuscules', () => {
    expect(rangAlphabetique(salles, 1)).toBe(0); // Bleu
    expect(rangAlphabetique(salles, 2)).toBe(1); // Émotions
    expect(rangAlphabetique(salles, 0)).toBe(2); // Fête
  });
});

describe('poseDeLaPiece', () => {
  const salles = [{ nom: 'Fête' }, { nom: 'Bleu' }, { nom: 'Émotions' }];
  it('met l’accueil dans le hall et une pose de peinture par salle, toujours la même', () => {
    expect(poseDeLaPiece(-1, salles)).toBe(POSE_HALL);
    expect(poseDeLaPiece(1, salles)).toBe(8);
    expect(poseDeLaPiece(2, salles)).toBe(9);
    expect(poseDeLaPiece(0, salles)).toBe(7);
    expect(poseDeLaPiece(1, salles)).toBe(poseDeLaPiece(1, salles));
  });
});

describe('urls', () => {
  it('pointe vers les images détourées', () => {
    expect(urlSilhouette(4)).toBe('/decor/personnage/pose4.webp');
    expect(urlVisage(8)).toBe('/decor/personnage/visage8.webp');
  });
});
