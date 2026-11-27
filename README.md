# Briauthé : galerie immersive 3D

Galerie 3D visitable dans le navigateur (desktop et mobile), offerte pour le 25 décembre 2026.
Une salle par dossier Google Drive, synchronisation hebdomadaire des nouvelles oeuvres.

Adresses : prod https://briauthé.fr (xn--briauth-hya.fr), préprod https://preprod.briauthé.fr (preprod.xn--briauth-hya.fr).
Serveur : VPS OVH, dossier /srv/briauthe-preprod et /srv/briauthe-prod, nginx derrière Traefik (Coolify), certificats Let's Encrypt automatiques.

## Travailler en local

Il faut Node 22 (ou plus récent).

    npm ci
    npm run dev      # site en direct sur http://localhost:5173
    npm test         # tests Vitest
    npm run build    # site construit dans dist/

## Déployer

    sh deploy/deployer.sh preprod
    sh deploy/deployer.sh prod

Le script construit le site (`npm ci && npm run build`), écrit `dist/version.txt`, puis publie `dist/`.
En régime normal, le déploiement est lancé par le kanban Spec to prod (voir .github/workflows/spec-to-prod.yml).

Sur le serveur, `/srv/briauthe-<env>/oeuvres` (images et catalogue venus de Drive) est servi sous `/oeuvres/`, en lecture seule ; le déploiement du site n'y touche jamais.

## Organisation

- site : sources du site (Vite + Three.js) ; site/public est copié tel quel.
- outils : scripts Node (`node outils/generer-demo.mjs` régénère le catalogue de démo de site/public/demo).
- deploy : docker compose, nginx et script de déploiement.
- docs/mvp : spec et tickets du MVP.
