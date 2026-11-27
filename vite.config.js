import { defineConfig } from 'vite';

// Le site vit dans site/ ; le build part dans dist/ à la racine du dépôt.
// site/public/ est copié tel quel dans dist/.
export default defineConfig({
  root: 'site',
  base: '/',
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
