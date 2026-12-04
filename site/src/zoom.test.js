import { describe, expect, it } from 'vitest';
import { retenir, SANS_ZOOM, ZOOM_MAX, zoomerVers } from './zoom.js';

const centre = { x: 200, y: 300 };

describe('zoomerVers', () => {
  it('garde le détail visé sous le doigt', () => {
    expect(zoomerVers(SANS_ZOOM, 2, { x: 250, y: 320 }, centre)).toEqual({ e: 2, x: -50, y: -20 });
  });

  it('reste entre 1 et le maximum', () => {
    expect(zoomerVers(SANS_ZOOM, 99, centre, centre).e).toBe(ZOOM_MAX);
    expect(zoomerVers({ e: 2, x: 40, y: 10 }, 0.2, centre, centre)).toEqual(SANS_ZOOM);
  });
});

describe('retenir', () => {
  const image = { x: 200, y: 300, largeur: 300, hauteur: 200 };
  const ecran = { largeur: 400, hauteur: 800 };

  it('ne laisse pas de vide sur un bord quand l’image dépasse', () => {
    expect(retenir({ e: 2, x: 999, y: 0 }, image, ecran).x).toBe(100);
    expect(retenir({ e: 2, x: -999, y: 0 }, image, ecran).x).toBe(-100);
  });

  it('centre l’axe où l’image tient dans l’écran', () => {
    expect(retenir({ e: 2, x: 0, y: 500 }, image, ecran).y).toBe(100);
  });
});
