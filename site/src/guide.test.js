import { describe, expect, it } from 'vitest';
import { conseils, enLettres, messageArrivee } from './guide.js';

describe('enLettres', () => {
  it('écrit les petits nombres en lettres, au féminin', () => {
    expect(enLettres(1)).toBe('une');
    expect(enLettres(3, true)).toBe('Trois');
    expect(enLettres(25)).toBe('25');
  });
});

describe('messageArrivee', () => {
  it('accueille dans le hall avec le nombre de salles', () => {
    expect(messageArrivee({ piece: 'hall', nombreSalles: 3 })).toBe('Bienvenue ! Trois salles à découvrir. Par laquelle veux-tu commencer ?');
    expect(messageArrivee({ piece: 'hall', nombreSalles: 1 })).toContain('Une salle');
    expect(messageArrivee({ piece: 'hall', nombreSalles: 3, retour: true })).toContain('autre salle');
  });

  it('présente la salle, avec le bon geste selon l’appareil', () => {
    expect(messageArrivee({ piece: 'salle', nom: 'Bleu', nombreOeuvres: 6 })).toBe('Voici la salle Bleu : 6 oeuvres. Clique sur une oeuvre pour la voir en grand.');
    expect(messageArrivee({ piece: 'salle', nom: 'Fête', nombreOeuvres: 1, mobile: true })).toBe('Voici la salle Fête : 1 oeuvre. Touche une oeuvre pour la voir en grand.');
  });
});

describe('conseils', () => {
  it('cite la salle des nouveautés dans le hall, et ne parle pas du plan sur téléphone', () => {
    expect(conseils({ piece: 'hall', nouveautes: 'Bleu' }).join(' ')).toContain('salle Bleu');
    expect(conseils({ piece: 'hall', mobile: true }).join(' ')).not.toContain('plan');
  });

  it('donne toujours au moins un conseil', () => {
    for (const c of [{ piece: 'hall' }, { piece: 'hall', mobile: true }, { piece: 'salle' }]) {
      expect(conseils(c).length).toBeGreaterThan(0);
    }
  });
});
