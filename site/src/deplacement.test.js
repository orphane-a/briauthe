import { describe, expect, it } from 'vitest';
import {
  estToucheDeplacement, estUnToucher, intentionClavier, limiter, limiterTangage, nomTouche, pas, RAYON, versCible,
} from './deplacement.js';

describe('clavier', () => {
  it('accepte les flèches, ZQSD et WASD', () => {
    expect(intentionClavier(new Set(['z']))).toMatchObject({ avant: 1, cote: 0 });
    expect(intentionClavier(new Set(['w']))).toMatchObject({ avant: 1 });
    expect(intentionClavier(new Set(['ArrowUp']))).toMatchObject({ avant: 1 });
    expect(intentionClavier(new Set(['s']))).toMatchObject({ avant: -1 });
    expect(intentionClavier(new Set(['q']))).toMatchObject({ cote: -1 });
    expect(intentionClavier(new Set(['a']))).toMatchObject({ cote: -1 });
    expect(intentionClavier(new Set(['d']))).toMatchObject({ cote: 1 });
    expect(intentionClavier(new Set(['ArrowLeft']))).toMatchObject({ tourner: 1 });
    expect(intentionClavier(new Set(['ArrowRight']))).toMatchObject({ tourner: -1 });
  });

  it('ignore la casse (verrouillage majuscule)', () => {
    expect(nomTouche({ key: 'Z' })).toBe('z');
    expect(nomTouche({ key: 'ArrowUp' })).toBe('ArrowUp');
  });

  it('reconnaît les touches à ne pas laisser faire défiler la page', () => {
    expect(estToucheDeplacement('ArrowDown')).toBe(true);
    expect(estToucheDeplacement('Enter')).toBe(false);
  });
});

describe('pas', () => {
  it('avance vers le nord (-z) quand on regarde devant', () => {
    const [dx, dz] = pas(0, 1, 0, 1);
    expect(dx).toBeCloseTo(0);
    expect(dz).toBeCloseTo(-1);
  });

  it('va à droite (+x) en pas de côté', () => {
    const [dx, dz] = pas(0, 0, 1, 1);
    expect(dx).toBeCloseTo(1);
    expect(dz).toBeCloseTo(0);
  });

  it('suit le regard : tourné d’un quart à gauche, avancer va vers l’ouest', () => {
    const [dx, dz] = pas(Math.PI / 2, 1, 0, 1);
    expect(dx).toBeCloseTo(-1);
    expect(dz).toBeCloseTo(0);
  });

  it('ne va pas plus vite en diagonale', () => {
    const [dx, dz] = pas(0, 1, 1, 1);
    expect(Math.hypot(dx, dz)).toBeCloseTo(1);
  });
});

describe('limiter (collisions)', () => {
  const limites = { minX: -3, maxX: 3, minZ: -3, maxZ: 3 };
  const porteSud = { mur: 'sud', centre: 0, largeur: 1.4 };

  it('empêche de traverser les murs', () => {
    expect(limiter({ x: 10, z: -10 }, limites)).toMatchObject({ x: 3 - RAYON, z: -3 + RAYON, porte: null });
  });

  it('laisse passer dans l’embrasure de la porte et signale le passage', () => {
    const r = limiter({ x: 0, z: 3.3 }, limites, [porteSud]);
    expect(r.z).toBeCloseTo(3.3);
    expect(r.porte).toBe(porteSud);
  });

  it('bloque à côté de la porte', () => {
    const r = limiter({ x: 2, z: 3.3 }, limites, [porteSud]);
    expect(r.z).toBe(3 - RAYON);
    expect(r.porte).toBeNull();
  });

  it('garde le visiteur entre les montants une fois dans l’embrasure', () => {
    const r = limiter({ x: 0.69, z: 3.2 }, limites, [porteSud]);
    expect(r.x).toBeLessThanOrEqual(0.7 - RAYON * 0.6 + 1e-9);
  });

  it('gère les portes des autres murs', () => {
    const porteEst = { mur: 'est', centre: 1, largeur: 1.4 };
    expect(limiter({ x: 3.3, z: 1 }, limites, [porteEst]).porte).toBe(porteEst);
  });
});

describe('versCible', () => {
  it('approche puis s’arrête à l’arrivée', () => {
    let p = { x: 0, z: 0 };
    const cible = { x: 2, z: 0 };
    for (let i = 0; i < 200 && p; i += 1) {
      const suivant = versCible(p, cible, 1 / 60);
      if (!suivant) break;
      expect(suivant.x).toBeGreaterThan(p.x);
      expect(suivant.x).toBeLessThanOrEqual(2);
      p = suivant;
    }
    expect(versCible(p, cible, 1 / 60)).toBeNull();
  });
});

describe('divers', () => {
  it('limite le tangage', () => {
    expect(limiterTangage(3)).toBeLessThan(1.2);
    expect(limiterTangage(-3)).toBeGreaterThan(-1.2);
  });

  it('distingue un toucher d’un glisser', () => {
    expect(estUnToucher({ x: 0, y: 0 }, { x: 3, y: 2 }, 150)).toBe(true);
    expect(estUnToucher({ x: 0, y: 0 }, { x: 30, y: 0 }, 150)).toBe(false);
    expect(estUnToucher({ x: 0, y: 0 }, { x: 0, y: 0 }, 900)).toBe(false);
  });
});

describe('limiter : obstacles et angles coupés', () => {
  const limites = {
    minX: -6, maxX: 6, minZ: -6, maxZ: 6, panCoupe: 1.6, obstacles: [{ x: 0, z: 0, rayon: 1.35 }],
  };

  it('fait le tour de la sculpture sans y entrer', () => {
    const p = limiter({ x: 0.2, z: 0.5 }, limites);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(1.35 + RAYON, 5);
  });

  it('ressort vers le sud quand on est pile au centre', () => {
    const p = limiter({ x: 0, z: 0 }, limites);
    expect(p.x).toBeCloseTo(0);
    expect(p.z).toBeGreaterThan(0);
  });

  it('reste devant le pan coupé d’un angle', () => {
    const p = limiter({ x: 5.6, z: -5.6 }, limites);
    expect(p.x - p.z).toBeLessThanOrEqual(6 + 6 - 1.6 - RAYON * Math.SQRT2 + 1e-9);
  });

  it('laisse passer loin des angles et des obstacles', () => {
    expect(limiter({ x: 3, z: 3 }, limites)).toEqual({ x: 3, z: 3, porte: null });
  });
});
