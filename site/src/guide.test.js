import { describe, expect, it } from 'vitest';
import { conseils, enLettres, messageArrivee, presentationSalle } from './guide.js';

describe('enLettres', () => {
  it('écrit les petits nombres en lettres, au féminin', () => {
    expect(enLettres(1)).toBe('une');
    expect(enLettres(3, true)).toBe('Trois');
    expect(enLettres(25)).toBe('25');
  });
});

describe('presentationSalle', () => {
  it('préfère le texte de l’artiste quand il existe', () => {
    expect(presentationSalle('Bleu', '  Le bleu des matins.  ')).toBe('Le bleu des matins.');
  });

  it('simule la présentation avec un texte de démonstration, par thème puis générique', () => {
    expect(presentationSalle('Émotions')).toContain('humeur');
    expect(presentationSalle('Paysages imaginaires')).toContain('existent nulle part');
    expect(presentationSalle('Fête')).toContain('l’artiste racontera bientôt');
  });
});

describe('messageArrivee', () => {
  it('explique la navigation dans le hall, sur ordinateur puis sur téléphone', () => {
    const ordi = messageArrivee({ piece: 'hall' });
    expect(ordi).toContain('flèches ou ZQSD');
    expect(ordi).toContain('arche');
    expect(ordi).not.toContain('mode démo');
    const mobile = messageArrivee({ piece: 'hall', mobile: true });
    expect(mobile).toContain('rond en bas à gauche');
    expect(mobile).not.toContain('ZQSD');
  });

  it('signale le mode démo', () => {
    expect(messageArrivee({ piece: 'hall', demo: true })).toContain('mode démo');
  });

  it('propose une autre salle quand on revient dans le hall', () => {
    expect(messageArrivee({ piece: 'hall', retour: true })).toContain('autre salle');
  });

  it('présente la salle : nom, nombre d’oeuvres et thème', () => {
    const texte = messageArrivee({ piece: 'salle', nom: 'Émotions', nombreOeuvres: 6 });
    expect(texte).toContain('Voici la salle Émotions');
    expect(texte).toContain('six oeuvres');
    expect(texte).toContain('humeur');
    expect(messageArrivee({ piece: 'salle', nom: 'Fête', nombreOeuvres: 1 })).toContain('une oeuvre.');
    expect(messageArrivee({ piece: 'salle', nom: 'Fête', nombreOeuvres: 2, presentation: 'Des soirées.' })).toContain('Des soirées.');
  });
});

describe('conseils', () => {
  it('cite la salle des nouveautés dans le hall, et ne parle pas du plan sur téléphone', () => {
    expect(conseils({ piece: 'hall', nouveautes: 'Bleu' }).join(' ')).toContain('salle Bleu');
    expect(conseils({ piece: 'hall', mobile: true }).join(' ')).not.toContain('plan');
  });

  it('donne le bon geste selon l’appareil dans les salles', () => {
    expect(conseils({ piece: 'salle' })[0]).toContain('Clique sur une oeuvre');
    expect(conseils({ piece: 'salle', mobile: true })[0]).toContain('Touche une oeuvre');
  });

  it('donne toujours au moins un conseil', () => {
    for (const c of [{ piece: 'hall' }, { piece: 'hall', mobile: true }, { piece: 'salle' }]) {
      expect(conseils(c).length).toBeGreaterThan(0);
    }
  });
});
