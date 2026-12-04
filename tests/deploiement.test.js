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

describe("prod : verrou d'ouverture du 25 décembre 2026", () => {
  const nginx = lire('deploy/nginx.prod.conf');

  it("ouvre à minuit heure de Paris, soit 2026-12-24T23 en UTC", () => {
    expect(nginx).toMatch(/map \$time_iso8601 \$galerie_ouverte \{/);
    expect(nginx).toContain('~^2026-12-24T23');
  });

  it('sert la page d\'attente par réécriture interne, sans redirection', () => {
    expect(nginx).toContain('rewrite ^ /attente/index.html last;');
    expect(nginx).not.toMatch(/return 30[12]/);
  });

  it('ne met noindex et no-store que verrou fermé (la prod reste indexable après)', () => {
    expect(nginx).not.toContain('add_header X-Robots-Tag "noindex');
    expect(nginx).toContain('add_header X-Robots-Tag $briauthe_robots always;');
    expect(nginx).toContain('add_header Cache-Control $briauthe_no_store always;');
  });

  it('laisse version.txt lisible pour le kanban', () => {
    expect(nginx).toMatch(/\/version\.txt\s+1;/);
  });
});

describe('préprod sans verrou', () => {
  it("n'a pas de verrou d'ouverture", () => {
    expect(lire('deploy/nginx.preprod.conf')).not.toContain('$galerie_ouverte');
  });
});

describe('page d\'attente', () => {
  const page = lire('site/public/attente/index.html');

  it('charge son image par un chemin absolu (elle est servie sous toutes les adresses)', () => {
    expect(page).toContain('src="/attente/fond-galerie.webp"');
    expect(page).not.toMatch(/(src|href)="fond-galerie/);
  });

  it('recharge vers / au plus une fois toutes les 30 secondes', () => {
    expect(page).toContain('location.replace("/")');
    expect(page).toContain('sessionStorage');
    expect(page).toContain('PAUSE = 30000');
  });
});
