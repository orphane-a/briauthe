import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ancreSalle, compteOeuvres } from './vue-a-plat.js';

describe('vue à plat', () => {
  it('accorde « oeuvre »', () => {
    expect(compteOeuvres(1)).toBe('1 oeuvre');
    expect(compteOeuvres(25)).toBe('25 oeuvres');
  });

  it('donne une ancre par salle', () => {
    expect(ancreSalle('aquarelles')).toBe('liste-aquarelles');
  });

  it("n'importe pas Three.js (doit marcher sans WebGL)", () => {
    const sources = ['vue-a-plat.js', 'vue-oeuvre.js', 'catalogue.js', 'chargement.js', 'rendu.js', 'main.js']
      .map((f) => readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'));
    for (const source of sources) expect(source).not.toMatch(/from 'three'/);
  });
});

describe('site/index.html', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

  it("a les balises d'aperçu de partage avec une image absolue", () => {
    for (const balise of ['og:title', 'og:description', 'og:image', 'og:url', 'twitter:card']) expect(html).toContain(balise);
    expect(html).toMatch(/og:image" content="https:\/\/[^"]+\/partage\.jpg"/);
  });

  it("garde la place de la dédicace et le lien « Voir en liste »", () => {
    expect(html).toContain('<!--DEDICACE-->');
    expect(html).toContain('Voir en liste');
  });
});
