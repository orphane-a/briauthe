import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { dedicaceEnHtml } from './site/src/chargement.js';

/** Écrit la dédicace (site/public/dedicace.txt) directement dans l'accueil : affichée sans attendre. */
const dedicace = () => ({
  name: 'briauthe-dedicace',
  transformIndexHtml(html) {
    const texte = readFileSync(new URL('./site/public/dedicace.txt', import.meta.url), 'utf8');
    return html.replace('<!--DEDICACE-->', dedicaceEnHtml(texte));
  },
});

// Le site vit dans site/ ; le build part dans dist/ à la racine du dépôt.
// site/public/ est copié tel quel dans dist/.
export default defineConfig({
  root: 'site',
  base: '/',
  plugins: [dedicace()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // Three.js pèse ~530 ko (~130 ko compressé) : chargé à part, seulement si WebGL est disponible.
    chunkSizeWarningLimit: 600,
  },
  server: {
    host: true,
  },
});
