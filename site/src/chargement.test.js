import { describe, expect, it, vi } from 'vitest';
import { dedicaceEnHtml, Progression, pourcentage } from './chargement.js';

describe('Progression', () => {
  it('avance selon le poids des tâches terminées', async () => {
    const vu = vi.fn();
    const p = new Progression(vu);
    let finirA;
    const a = new Promise((r) => { finirA = r; });
    p.suivre(a, 3);
    const b = p.suivre(Promise.resolve(), 1);
    expect(p.fraction).toBe(0);
    await b;
    expect(p.fraction).toBe(0.25);
    finirA();
    await a;
    await Promise.resolve();
    expect(p.fraction).toBe(1);
    expect(vu).toHaveBeenLastCalledWith(1);
  });

  it("compte une tâche échouée comme terminée, sans avaler l'erreur", async () => {
    const p = new Progression();
    const echec = p.suivre(Promise.reject(new Error('404')));
    await expect(echec).rejects.toThrow('404');
    await Promise.resolve();
    expect(p.fraction).toBe(1);
  });

  it('vaut 0 sans tâche', () => {
    expect(new Progression().fraction).toBe(0);
  });
});

describe('pourcentage', () => {
  it('arrondit et borne', () => {
    expect(pourcentage(0.4271)).toBe('43 %');
    expect(pourcentage(2)).toBe('100 %');
    expect(pourcentage(Number.NaN)).toBe('0 %');
  });
});

describe('dedicaceEnHtml', () => {
  it('fait des paragraphes et garde les retours à la ligne', () => {
    expect(dedicaceEnHtml('Pour toi\nJoyeux Noël\n\nAnne')).toBe('<p>Pour toi<br>Joyeux Noël</p>\n<p>Anne</p>');
  });

  it('échappe le HTML', () => {
    expect(dedicaceEnHtml('<script>"x" & y')).toBe('<p>&lt;script&gt;&quot;x&quot; &amp; y</p>');
  });

  it('accepte les fins de ligne Windows et un texte vide', () => {
    expect(dedicaceEnHtml('a\r\n\r\nb')).toBe('<p>a</p>\n<p>b</p>');
    expect(dedicaceEnHtml('')).toBe('');
  });
});
