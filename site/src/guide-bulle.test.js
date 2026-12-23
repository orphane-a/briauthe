// La bulle de la guide ne doit jamais défiler de gauche à droite (ticket 125).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Toutes les déclarations d'un sélecteur, y compris dans les règles @media. */
function declarations(selecteur) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selecteurs]) => selecteurs.split(',').some((s) => s.trim() === selecteur))
    .map(([, , corps]) => corps)
    .join(';');
}

describe('bulle de la guide', () => {
  it('ne défile pas elle-même : sa pointe, qui dépasse à droite, créerait un défilement horizontal', () => {
    expect(declarations('.guide-bulle::after')).toMatch(/right:\s*-\d/);
    expect(declarations('.guide-bulle')).not.toMatch(/overflow/);
  });

  it('fait défiler un texte trop long de haut en bas seulement', () => {
    expect(declarations('.guide-bulle')).toMatch(/max-height:/);
    expect(declarations('.guide-texte')).toMatch(/overflow-y:\s*auto/);
    expect(declarations('.guide-texte')).toMatch(/overflow-x:\s*hidden/);
  });

  it('coupe un mot trop long au lieu de le laisser déborder', () => {
    expect(declarations('.guide-texte')).toMatch(/overflow-wrap:\s*anywhere/);
  });
});
