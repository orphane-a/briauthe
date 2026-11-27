import { describe, expect, it } from 'vitest';
import { agencerSalle, REGLES, tailleOeuvre } from './agencement.js';

const formats = [[3000, 2000], [2000, 3000], [2400, 2400], [3200, 1800], [1000, 4000]];
const oeuvres = (n) => Array.from({ length: n }, (_, i) => {
  const [largeur, hauteur] = formats[i % formats.length];
  return { largeur, hauteur };
});

describe('tailleOeuvre', () => {
  it('donne 1,2 m au côté le plus long et respecte les proportions', () => {
    expect(tailleOeuvre(3000, 2000)).toEqual({ largeur: 1.2, hauteur: 0.8 });
    expect(tailleOeuvre(2000, 3000)).toEqual({ largeur: 0.8, hauteur: 1.2 });
    expect(tailleOeuvre(500, 500)).toEqual({ largeur: 1.2, hauteur: 1.2 });
  });

  it('ne plante pas sur des dimensions absentes', () => {
    expect(tailleOeuvre(undefined, 0)).toEqual({ largeur: 1.2, hauteur: 1.2 });
  });
});

describe.each([1, 6, 25, 40, 41, 80])('salle de %i oeuvres', (n) => {
  const salle = agencerSalle(oeuvres(n));

  it('place toutes les oeuvres, une seule fois chacune', () => {
    expect(salle.oeuvres).toHaveLength(n);
    expect(new Set(salle.oeuvres.map((o) => o.index)).size).toBe(n);
  });

  it('garde au moins 1,5 m entre deux oeuvres voisines du même mur', () => {
    const parMur = Map.groupBy(salle.oeuvres, (o) => o.mur);
    for (const liste of parMur.values()) {
      for (let i = 1; i < liste.length; i += 1) {
        expect(liste[i].debutSurMur - liste[i - 1].finSurMur).toBeGreaterThanOrEqual(REGLES.espaceMin - 1e-9);
      }
    }
  });

  it('accroche les oeuvres dans les murs, à hauteur d’yeux', () => {
    for (const o of salle.oeuvres) {
      expect(Math.abs(o.x)).toBeLessThanOrEqual(salle.largeur / 2);
      expect(Math.abs(o.z)).toBeLessThanOrEqual(salle.profondeur / 2);
      expect(o.y).toBe(REGLES.hauteurCentre);
      expect(o.y + o.hauteur / 2).toBeLessThan(salle.hauteur);
    }
  });

  it('laisse la porte libre', () => {
    for (const o of salle.oeuvres.filter((x) => x.mur.startsWith('sud'))) {
      expect(Math.abs(o.x) - o.largeur / 2).toBeGreaterThanOrEqual(salle.porte.largeur / 2);
    }
  });

  it('remplit les murs dans l’ordre : ouest, nord, est, sud', () => {
    const ordre = ['ouest', 'nord', 'est', 'sud-droite', 'sud-gauche'];
    const rangs = salle.oeuvres.map((o) => ordre.indexOf(o.mur));
    expect(rangs).toEqual([...rangs].sort((a, b) => a - b));
    expect(salle.oeuvres.map((o) => o.index)).toEqual([...Array(n).keys()]);
  });

  it('a une taille d’au moins 6 m × 6 m', () => {
    expect(salle.largeur).toBeGreaterThanOrEqual(6);
    expect(salle.profondeur).toBeGreaterThanOrEqual(6);
  });
});

describe('forme de la salle', () => {
  it('grandit avec le nombre d’oeuvres', () => {
    const petite = agencerSalle(oeuvres(6));
    const grande = agencerSalle(oeuvres(25));
    expect(grande.largeur * grande.profondeur).toBeGreaterThan(petite.largeur * petite.profondeur);
  });

  it('reste à peu près carrée jusqu’à 40 oeuvres', () => {
    const salle = agencerSalle(oeuvres(40));
    expect(salle.couloir).toBe(false);
    expect(salle.profondeur / salle.largeur).toBeLessThan(1.3);
  });

  it('s’allonge en couloir au-delà de 40 oeuvres', () => {
    const salle = agencerSalle(oeuvres(41));
    expect(salle.couloir).toBe(true);
    expect(salle.largeur).toBe(REGLES.largeurCouloir);
    expect(salle.profondeur).toBeGreaterThan(salle.largeur * 1.5);
  });

  it('fait entrer le visiteur par la porte, face au nord', () => {
    const salle = agencerSalle(oeuvres(6));
    expect(salle.porte.z).toBe(salle.profondeur / 2);
    expect(salle.depart.z).toBeLessThan(salle.profondeur / 2);
    expect(salle.depart.regard).toBe(0);
  });
});
