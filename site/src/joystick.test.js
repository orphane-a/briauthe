import { describe, expect, it } from 'vitest';
import { vecteurJoystick } from './joystick.js';

describe('vecteurJoystick', () => {
  it('ne bouge pas dans la zone morte', () => {
    expect(vecteurJoystick(5, -5, 60)).toMatchObject({ avant: 0, cote: 0 });
  });

  it('avance quand on pousse vers le haut', () => {
    const v = vecteurJoystick(0, -60, 60);
    expect(v.avant).toBeCloseTo(1);
    expect(v.cote).toBeCloseTo(0);
  });

  it('va à droite quand on pousse vers la droite', () => {
    expect(vecteurJoystick(60, 0, 60).cote).toBeCloseTo(1);
  });

  it('plafonne la force et garde la manette dans le cercle', () => {
    const v = vecteurJoystick(0, 200, 60);
    expect(v.avant).toBeCloseTo(-1);
    expect(v.y).toBeCloseTo(60);
  });

  it('dose la vitesse entre le centre et le bord', () => {
    const v = vecteurJoystick(0, -35, 60);
    expect(v.avant).toBeGreaterThan(0.3);
    expect(v.avant).toBeLessThan(0.8);
  });
});
