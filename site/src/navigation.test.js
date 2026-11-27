import { describe, expect, it } from 'vitest';
import { agencerHall, departDevant, REGLES } from './agencement.js';
import { adressePour, distancePorte, salleDepuisAdresse, salleLaPlusRecente } from './navigation.js';

const salles = [
  { id: 'aquarelles', oeuvres: [{ ajoutee_le: '2026-11-02' }, { ajoutee_le: '2026-12-01' }] },
  { id: 'portraits', oeuvres: [{ ajoutee_le: '2026-12-10' }] },
  { id: 'paysages', oeuvres: [{ ajoutee_le: null }] },
];

describe('adresse', () => {
  it('ouvre la bonne salle depuis un lien partagé', () => {
    expect(salleDepuisAdresse('#salle=portraits', salles)).toBe(1);
  });
  it('va au hall sans salle ou avec une salle inconnue', () => {
    expect(salleDepuisAdresse('', salles)).toBe(-1);
    expect(salleDepuisAdresse('#salle=disparue', salles)).toBe(-1);
  });
  it('fait l’aller-retour', () => {
    expect(salleDepuisAdresse(adressePour(salles[2]), salles)).toBe(2);
    expect(adressePour(null)).toBe('#');
  });
  it('encode les identifiants', () => {
    expect(salleDepuisAdresse(adressePour({ id: 'été 2026' }), [{ id: 'été 2026' }])).toBe(0);
  });
});

describe('salleLaPlusRecente', () => {
  it('choisit la salle de la dernière oeuvre ajoutée', () => {
    expect(salleLaPlusRecente(salles)).toBe(1);
  });
  it('renvoie -1 sans aucune date', () => {
    expect(salleLaPlusRecente([{ oeuvres: [{}] }])).toBe(-1);
  });
});

describe.each([1, 2, 5, 12])('hall de %i salles', (n) => {
  const hall = agencerHall(n);

  it('a une porte par salle, dans l’ordre', () => {
    expect(hall.portes.map((p) => p.index)).toEqual([...Array(n).keys()]);
  });

  it('commence par le mur nord', () => {
    expect(hall.portes[0].mur).toBe('nord');
  });

  it('garde les portes dans les murs et sans chevauchement', () => {
    const parMur = Map.groupBy(hall.portes, (p) => p.mur);
    for (const [mur, portes] of parMur) {
      const demi = mur === 'nord' ? hall.largeur / 2 : hall.profondeur / 2;
      for (const p of portes) expect(Math.abs(p.centre) + p.largeur / 2).toBeLessThanOrEqual(demi);
      const tri = [...portes].sort((a, b) => a.centre - b.centre);
      for (let i = 1; i < tri.length; i += 1) {
        expect(tri[i].centre - tri[i - 1].centre).toBeGreaterThanOrEqual(REGLES.porteLargeur);
      }
    }
  });

  it('fait arriver le visiteur loin des portes', () => {
    for (const p of hall.portes) {
      expect(distancePorte(hall.depart, p, hall.largeur, hall.profondeur)).toBeGreaterThan(1.5);
    }
  });
});

describe('departDevant', () => {
  it('place le visiteur devant la porte, dos à elle', () => {
    const d = departDevant({ mur: 'nord', centre: 2 }, 10, 8);
    expect(d).toMatchObject({ x: 2, regard: Math.PI });
    expect(d.z).toBeGreaterThan(-4);
    const e = departDevant({ mur: 'est', centre: -1 }, 10, 8);
    expect(e).toMatchObject({ z: -1, regard: Math.PI / 2 });
    expect(e.x).toBeLessThan(5);
  });
});

describe('distancePorte', () => {
  it('mesure jusqu’au milieu de la porte', () => {
    expect(distancePorte({ x: 0, z: 0 }, { mur: 'nord', centre: 0 }, 8, 8)).toBe(4);
  });
});
