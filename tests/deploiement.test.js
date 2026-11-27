// Garde-fous sur la configuration de déploiement (ticket 1).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');

describe('deploy/deployer.sh', () => {
  const script = lire('deploy/deployer.sh');

  it('construit le site avant de publier', () => {
    expect(script).toMatch(/npm ci\s*\n\s*npm run build/);
  });

  it('publie dist/ et y écrit version.txt', () => {
    expect(script).toContain('tar -czf - -C dist .');
    expect(script).toContain('git rev-parse HEAD > dist/version.txt');
  });

  it('crée le dossier des oeuvres sans y toucher ensuite', () => {
    expect(script).toContain('$DOSSIER/oeuvres');
    expect(script).not.toMatch(/rm -rf \$DOSSIER\/oeuvres/);
  });
});

describe.each(['preprod', 'prod'])('environnement %s', (env) => {
  const nginx = lire(`deploy/nginx.${env}.conf`);
  const compose = lire(`deploy/docker-compose.${env}.yml`);

  it('monte les oeuvres en lecture seule', () => {
    expect(compose).toContain('- ./oeuvres:/srv/oeuvres:ro');
  });

  it('sert /oeuvres/ depuis le volume', () => {
    expect(nginx).toMatch(/location \^~ \/oeuvres\/ \{\s*alias \/srv\/oeuvres\/;/);
  });

  it("n'utilise add_header qu'au niveau du serveur (sinon les en-têtes de sécurité sautent)", () => {
    const blocsLocation = nginx.match(/location[^{]*\{[^}]*\}/g) ?? [];
    for (const bloc of blocsLocation) expect(bloc).not.toContain('add_header');
  });

  it('ne met pas les images en cache immuable', () => {
    expect(nginx).not.toContain('immutable');
  });
});

describe('préprod non indexée', () => {
  const nginx = lire('deploy/nginx.preprod.conf');

  it('envoie X-Robots-Tag noindex sur toutes les réponses', () => {
    expect(nginx).toContain('add_header X-Robots-Tag "noindex, nofollow" always;');
  });

  it('interdit tout dans robots.txt', () => {
    expect(nginx).toContain('Disallow: /');
  });
});

describe('prod indexable', () => {
  it("n'envoie pas noindex", () => {
    expect(lire('deploy/nginx.prod.conf')).not.toContain('noindex');
  });
});
