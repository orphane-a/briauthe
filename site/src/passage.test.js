import { describe, expect, it } from 'vitest';
import { agencerHall, agencerSalle, departDevant } from './agencement.js';
import { RAYON } from './deplacement.js';
import { distancePorte } from './navigation.js';
import {
  archeLaPlusProche, chevauchent, emprise, sallesMasquees,
  cheminPassage, demiLargeurPassage, depuisSas, lacetVersHall, limiterVisite, longueurChemin, modeSaut,
  pieceCourante, piecesEnMemoire, poseSalle, PROFONDEUR_SAS, salleVoisine, SEUIL_CHARGEMENT, SEUIL_LIBERATION,
  versHall, versSalle, versSas,
} from './passage.js';

const oeuvres = (n) => Array.from({ length: n }, () => ({ largeur: 1200, hauteur: 900 }));
const hall = agencerHall(3); // une arche à l'ouest, au nord et à l'est
const salle = agencerSalle(oeuvres(8));
const parMur = (mur) => hall.portes.find((p) => p.mur === mur);
const proche = (a, b) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.z).toBeCloseTo(b.z, 6);
};

describe('poseSalle : la salle derrière son arche', () => {
  it.each(['ouest', 'nord', 'est'])('la porte de la salle fait face à l’arche %s, au bout du sas', (mur) => {
    const arche = parMur(mur);
    const pose = poseSalle(arche, hall, salle);
    // La porte (milieu du mur sud de la salle) est dans l'axe de l'arche, à la profondeur du sas.
    const porte = versHall(pose, { x: 0, z: salle.profondeur / 2 });
    const sas = versSas(pose, porte);
    expect(sas.t).toBeCloseTo(0, 6);
    expect(sas.d).toBeCloseTo(PROFONDEUR_SAS, 6);
    // Le sas fait 1 m entre les deux murs de 20 cm.
    expect(PROFONDEUR_SAS).toBeCloseTo(1.4, 6);
  });

  it('place la salle hors du hall', () => {
    for (const arche of hall.portes) {
      const pose = poseSalle(arche, hall, salle);
      for (const coin of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = versHall(pose, { x: (coin[0] * salle.largeur) / 2, z: (coin[1] * salle.profondeur) / 2 });
        const dedans = Math.abs(p.x) < hall.largeur / 2 && Math.abs(p.z) < hall.profondeur / 2;
        expect(dedans).toBe(false);
      }
    }
  });

  it('tourne la salle pour que son entrée regarde vers l’extérieur du hall', () => {
    // Le regard « vers le nord » de la salle s'éloigne du hall.
    expect(lacetVersHall(poseSalle(parMur('nord'), hall, salle), 0)).toBeCloseTo(0);
    expect(lacetVersHall(poseSalle(parMur('ouest'), hall, salle), 0)).toBeCloseTo(Math.PI / 2);
    expect(lacetVersHall(poseSalle(parMur('est'), hall, salle), 0)).toBeCloseTo(-Math.PI / 2);
  });
});

describe('passage d’un repère à l’autre', () => {
  it.each(['ouest', 'nord', 'est'])('fait l’aller-retour hall ↔ salle et hall ↔ sas (%s)', (mur) => {
    const pose = poseSalle(parMur(mur), hall, salle);
    const p = { x: 1.3, z: -2.7 };
    proche(versHall(pose, versSalle(pose, p)), p);
    proche(versSalle(pose, versHall(pose, p)), p);
    proche(depuisSas(pose, versSas(pose, p)), p);
  });

  it('garde les distances', () => {
    const pose = poseSalle(parMur('ouest'), hall, salle);
    const a = versHall(pose, { x: 0, z: 0 });
    const b = versHall(pose, { x: 3, z: 4 });
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(5, 6);
  });

  it('ressortir de la salle ramène devant son arche, dans le prolongement du pas', () => {
    const arche = parMur('est');
    const pose = poseSalle(arche, hall, salle);
    const devant = departDevant(arche, hall.largeur, hall.profondeur);
    const sas = versSas(pose, devant);
    expect(sas.t).toBeCloseTo(0, 6);
    expect(sas.d).toBeLessThan(0); // côté hall
  });
});

describe('limiterVisite : collisions de part et d’autre de la porte', () => {
  const arche = parMur('nord');
  const pose = poseSalle(arche, hall, salle);
  const contexte = (ici) => ({
    ici,
    hall: { limites: { minX: -hall.largeur / 2, maxX: hall.largeur / 2, minZ: -hall.profondeur / 2, maxZ: hall.profondeur / 2, panCoupe: hall.panCoupe } },
    salle: {
      pose,
      porte: salle.porte,
      limites: { minX: -salle.largeur / 2, maxX: salle.largeur / 2, minZ: -salle.profondeur / 2, maxZ: salle.profondeur / 2 },
    },
  });

  it('laisse traverser le sas dans l’axe', () => {
    for (let d = -1; d <= PROFONDEUR_SAS + 1; d += 0.1) {
      const p = depuisSas(pose, { t: 0, d });
      proche(limiterVisite(p, contexte('hall')), p);
    }
  });

  it('retient le visiteur contre les murs du sas qui se resserre', () => {
    const p = depuisSas(pose, { t: 1, d: 1.1 });
    const r = versSas(pose, limiterVisite(p, contexte('hall')));
    expect(Math.abs(r.t)).toBeLessThanOrEqual(demiLargeurPassage(1.1, 1.1, 0.7));
    expect(r.d).toBeCloseTo(1.1, 6);
  });

  it('ferme le mur du hall à côté de l’arche', () => {
    const p = depuisSas(pose, { t: 2, d: 0.1 });
    const r = versSas(pose, limiterVisite(p, contexte('hall')));
    expect(r.d).toBeLessThanOrEqual(-RAYON + 1e-9);
  });

  it('applique les murs de la salle une fois entré', () => {
    const p = versHall(pose, { x: salle.largeur, z: 0 });
    const r = versSalle(pose, limiterVisite(p, contexte('salle')));
    expect(r.x).toBeCloseTo(salle.largeur / 2 - RAYON, 6);
  });

  it('ferme l’arche quand la salle n’est pas construite', () => {
    const p = depuisSas(pose, { t: 0, d: 0.5 });
    const r = versSas(pose, limiterVisite(p, { ...contexte('hall'), salle: null }));
    expect(r.d).toBeLessThanOrEqual(-RAYON + 1e-9);
  });

  it('ferme la porte de la salle quand le hall n’est pas construit', () => {
    const p = depuisSas(pose, { t: 0, d: 0.5 });
    const r = versSas(pose, limiterVisite(p, { ...contexte('salle'), hall: null }));
    expect(r.d).toBeGreaterThanOrEqual(PROFONDEUR_SAS + RAYON - 1e-9);
  });
});

describe('pieceCourante : détection au franchissement', () => {
  it('passe dans la salle après le milieu du sas, et revient au hall avant', () => {
    expect(pieceCourante(-2, 'hall')).toBe('hall');
    expect(pieceCourante(PROFONDEUR_SAS / 2, 'hall')).toBe('hall');
    expect(pieceCourante(PROFONDEUR_SAS, 'hall')).toBe('salle');
    expect(pieceCourante(PROFONDEUR_SAS / 2, 'salle')).toBe('salle');
    expect(pieceCourante(0, 'salle')).toBe('hall');
  });
  it('ne bascule pas à chaque petit pas autour du seuil', () => {
    const milieu = PROFONDEUR_SAS / 2;
    let ici = 'hall';
    for (const d of [milieu + 0.05, milieu - 0.05, milieu + 0.05]) ici = pieceCourante(d, ici);
    expect(ici).toBe('hall');
  });
});

describe('pièces à garder ou à libérer', () => {
  it('prépare la salle dont on approche l’arche, à moins de 4,5 m', () => {
    expect(salleVoisine([{ index: 0, distance: 7 }, { index: 1, distance: SEUIL_CHARGEMENT + 0.1 }])).toBeNull();
    expect(salleVoisine([{ index: 0, distance: 7 }, { index: 1, distance: 4.4 }])).toBe(1);
  });
  it('la garde jusqu’au seuil de libération, puis la libère', () => {
    expect(salleVoisine([{ index: 1, distance: 4.8 }], 1)).toBe(1);
    expect(salleVoisine([{ index: 1, distance: SEUIL_LIBERATION + 0.1 }], 1)).toBeNull();
  });
  it('change de salle voisine quand une autre arche est nettement plus proche', () => {
    expect(salleVoisine([{ index: 0, distance: 2.8 }, { index: 1, distance: 2.6 }], 0)).toBe(0);
    expect(salleVoisine([{ index: 0, distance: 4.7 }, { index: 1, distance: 1.5 }], 0)).toBe(1);
  });
  it('jamais plus de deux pièces en mémoire', () => {
    expect(piecesEnMemoire(-1, null)).toEqual([-1]);
    expect(piecesEnMemoire(-1, 2)).toEqual([-1, 2]);
    expect(piecesEnMemoire(2, -1)).toEqual([2, -1]);
  });
});

describe('sauts sans marcher', () => {
  it('glisse si la porte est proche, sinon bref fondu ; placement direct si mouvement réduit', () => {
    expect(modeSaut(4, false)).toBe('glisser');
    expect(modeSaut(8, false)).toBe('fondu');
    expect(modeSaut(2, true)).toBe('placer');
  });
  it('le chemin passe devant l’arche puis dans l’axe du sas', () => {
    const pose = poseSalle(parMur('ouest'), hall, salle);
    const arrivee = versHall(pose, salle.depart);
    const chemin = cheminPassage(pose, 'salle', arrivee);
    expect(versSas(pose, chemin[0]).d).toBeLessThan(0);
    expect(versSas(pose, chemin[1]).d).toBeGreaterThan(PROFONDEUR_SAS);
    expect(versSas(pose, chemin[1]).t).toBeCloseTo(0, 6);
    expect(chemin.at(-1)).toEqual(arrivee);
    expect(longueurChemin({ x: 0, z: 0 }, [{ x: 3, z: 4 }, { x: 3, z: 0 }])).toBeCloseTo(9);
  });
});

describe('centre du hall sans image d’oeuvre', () => {
  it.each([2, 3, 5, 8])('avec %i salles, le centre du hall est au-delà du seuil de libération', (n) => {
    const h = agencerHall(n);
    const arches = h.portes.map((p) => ({ index: p.index, distance: distancePorte({ x: 0, z: 0 }, p, h.largeur, h.profondeur) }));
    expect(salleVoisine(arches)).toBeNull();
  });
});

describe('toutes les salles construites dès l’entrée', () => {
  it('les salles de taille courante ne se recouvrent pas derrière leurs arches', () => {
    const h = agencerHall(3);
    const e = h.portes.map((p) => emprise(poseSalle(p, h, salle), salle));
    expect(chevauchent(e[0], e[1])).toBe(false);
    expect(chevauchent(e[1], e[2])).toBe(false);
    expect(sallesMasquees(e, 1).size).toBe(0);
  });
  it('masque une grande salle qui recouvre la salle active, et seulement elle', () => {
    const grande = agencerSalle(oeuvres(40)); // grande salle presque carrée
    const h = agencerHall(3);
    const e = [emprise(poseSalle(h.portes[0], h, grande), grande), emprise(poseSalle(h.portes[1], h, grande), grande),
      emprise(poseSalle(h.portes[2], h, salle), salle)];
    expect(chevauchent(e[0], e[1])).toBe(true);
    expect([...sallesMasquees(e, 0)]).toEqual([1]);
    expect([...sallesMasquees(e, 1)]).toEqual([0]);
    expect(sallesMasquees(e, null).size).toBe(0);
  });
  it('l’emprise d’une salle est hors du hall et contient sa porte', () => {
    const h = agencerHall(3);
    const pose = poseSalle(h.portes[0], h, salle);
    const e = emprise(pose, salle);
    const porte = depuisSas(pose, { t: 0, d: PROFONDEUR_SAS });
    expect(e.maxX).toBeLessThanOrEqual(-h.largeur / 2 + 1e-9);
    expect(porte.x).toBeLessThanOrEqual(e.maxX + 1e-9);
  });
  it('choisit l’arche la plus proche', () => {
    expect(archeLaPlusProche([{ index: 0, distance: 6 }, { index: 2, distance: 3 }])).toBe(2);
    expect(archeLaPlusProche([])).toBeNull();
  });
});
