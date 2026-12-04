import { describe, expect, it } from 'vitest';
import {
  agencerHall, agencerSalle, decorMurSud, placerPorteEntree, REGLES, tailleOeuvre,
} from './agencement.js';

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

describe.each([1, 2, 3, 7])('porte d’entrée d’un hall de %i salles', (n) => {
  const hall = agencerHall(n);
  const ratio = 982 / 1526;
  const { porte, plaque } = placerPorteEntree(hall, ratio);
  const corniche = hall.hauteur - 0.15;

  it('est au centre du mur sud, posée au sol, tournée vers le hall, juste décollée du mur', () => {
    expect(porte.mur).toBe('sud');
    expect(porte.x).toBe(0);
    expect(porte.y - porte.hauteur / 2).toBeCloseTo(0, 9);
    expect(porte.rotation).toBe(Math.PI);
    const decollement = hall.profondeur / 2 - porte.z;
    expect(decollement).toBeGreaterThan(0);
    expect(decollement).toBeLessThanOrEqual(0.03 + 1e-9);
  });

  it('mesure 2,6 m de haut et garde les proportions de l’image', () => {
    expect(porte.hauteur).toBeCloseTo(2.6, 9);
    expect(porte.largeur / porte.hauteur).toBeCloseTo(ratio, 9);
  });

  it('reste sous la corniche et loin des pans coupés', () => {
    expect(porte.hauteur).toBeLessThan(corniche);
    expect(porte.largeur / 2).toBeLessThan(hall.largeur / 2 - hall.panCoupe);
  });

  it('ne touche aucune arche et n’est pas un passage', () => {
    expect(hall.portes.some((p) => p.mur === 'sud')).toBe(false);
    expect(hall.portes).not.toContain(porte);
  });

  it('a un seuil qui comble le bas de la porte, sans dépasser sa largeur', () => {
    expect(porte.seuil.hauteur).toBeCloseTo(0.06, 2);
    expect(porte.seuil.largeur).toBeLessThanOrEqual(porte.largeur);
    // Entre le mur et l'image : les pieds des poteaux restent devant lui.
    expect(porte.seuil.saillie).toBeLessThan(hall.profondeur / 2 - porte.z);
  });

  it('se tient devant la plinthe (2 cm) pour ne pas scintiller', () => {
    expect(hall.profondeur / 2 - porte.z).toBeGreaterThan(0.02);
  });

  it('place la plaque entière et lisible, sans chevaucher la porte ni la corniche', () => {
    const auNord = hall.portes.some((p) => p.mur === 'nord');
    expect(plaque.mur).toBe(auNord ? 'sud' : 'nord');
    expect(plaque.y + plaque.hauteur / 2).toBeLessThan(corniche);
    if (auNord) {
      expect(plaque.centre).toBe(0);
      expect(plaque.y - plaque.hauteur / 2).toBeGreaterThan(porte.hauteur);
    }
  });
});

describe('placerPorteEntree', () => {
  it('suit la maquette : plaque au sud centrée à 3,29 m, haut à 3,82 m', () => {
    const { plaque } = placerPorteEntree(agencerHall(1));
    expect(plaque.y).toBeCloseTo(3.29, 2);
    expect(plaque.y + plaque.hauteur / 2).toBeCloseTo(3.82, 2);
  });

  it('laisse la plaque sur le mur nord pour un hall à deux salles', () => {
    expect(placerPorteEntree(agencerHall(2)).plaque.mur).toBe('nord');
  });

  it('rapetisse une image très large pour qu’elle tienne entre les pans coupés', () => {
    const hall = agencerHall(3);
    const { porte } = placerPorteEntree(hall, 6);
    expect(porte.largeur / 2).toBeLessThan(hall.largeur / 2 - hall.panCoupe);
    expect(porte.largeur / porte.hauteur).toBeCloseTo(6, 9);
  });

  it('ne plante pas sur un ratio absent ou invalide', () => {
    const { porte } = placerPorteEntree(agencerHall(1), 0);
    expect(porte.hauteur).toBeCloseTo(2.6, 9);
    expect(porte.largeur).toBeGreaterThan(0);
  });
});

describe.each([1, 2, 3, 7])('décor du mur sud d’un hall de %i salles', (n) => {
  const hall = agencerHall(n);
  const decor = decorMurSud(hall);
  const { porte, plaque } = placerPorteEntree(hall);
  const bord = hall.largeur / 2 - hall.panCoupe;

  it('laisse la porte et la plaque dans une zone centrale lisse', () => {
    const zone = Math.min(...decor.pilastres.map((p) => Math.abs(p.x) - p.largeur / 2));
    expect(zone).toBeGreaterThan(porte.largeur / 2);
    expect(zone).toBeGreaterThan(plaque.largeur / 2);
    for (const p of decor.panneaux) expect(Math.abs(p.x) - p.largeur / 2).toBeGreaterThan(zone);
  });

  it('a des panneaux symétriques, entre les pans coupés, sous la frise et au-dessus de la plinthe', () => {
    expect(decor.panneaux.length).toBeGreaterThanOrEqual(2);
    expect(decor.panneaux.reduce((t, p) => t + p.x, 0)).toBeCloseTo(0, 9);
    for (const p of decor.panneaux) {
      expect(Math.abs(p.x) + p.largeur / 2).toBeLessThan(bord);
      expect(p.largeur).toBeLessThanOrEqual(1.8 + 1e-9);
      expect(p.bas).toBeGreaterThan(0.08);
      expect(p.haut).toBeLessThan(decor.frise.y);
    }
  });

  it('place la frise au-dessus de la plaque et sous la corniche', () => {
    expect(decor.frise.y).toBeLessThan(hall.hauteur - 0.15);
    if (plaque.mur === 'sud') expect(decor.frise.y).toBeGreaterThan(plaque.y + plaque.hauteur / 2);
  });
});
