import { describe, expect, it } from 'vitest';
import { agencerHall } from './agencement.js';
import { rectangleSalle, traitEntree } from './plan.js';

describe('traitEntree', () => {
  it('dessine la porte d’entrée au centre du mur sud du hall', () => {
    const t = traitEntree(10, 13);
    expect(t.y1).toBe(6.5);
    expect(t.y2).toBe(6.5);
    expect(t.x1 + t.x2).toBe(0);
    expect(t.x2 - t.x1).toBeGreaterThan(1);
  });

  it('ne se confond avec aucune salle du plan', () => {
    for (const n of [1, 2, 3, 7]) {
      const hall = agencerHall(n);
      const t = traitEntree(hall.largeur, hall.profondeur);
      for (const porte of hall.portes) {
        const r = rectangleSalle(porte, hall.largeur, hall.profondeur);
        const croise = r.x < t.x2 && r.x + r.largeur > t.x1 && r.y <= t.y1 && r.y + r.hauteur >= t.y1;
        expect(croise).toBe(false);
      }
    }
  });
});
