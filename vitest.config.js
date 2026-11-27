import { defineConfig } from 'vitest/config';

// Les tests se lancent depuis la racine (site/, outils/, deploy/), pas depuis site/ comme Vite.
export default defineConfig({
  test: {
    include: ['site/src/**/*.test.js', 'outils/**/*.test.{js,mjs}', 'tests/**/*.test.js'],
    environment: 'node',
  },
});
