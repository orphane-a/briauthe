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

## Verrou d'ouverture du 25 décembre 2026

La préprod et la prod reçoivent exactement le même `dist/`. Seul nginx fait la différence.

- Préprod (`deploy/nginx.preprod.conf`) : aucun verrou, le vrai site est toujours visible. Elle reste non indexée (X-Robots-Tag noindex, robots.txt en Disallow). Une protection par mot de passe est proposée en commentaire dans ce fichier, désactivée tant qu'elle n'est pas validée.
- Prod (`deploy/nginx.prod.conf`) : un `map` sur `$time_iso8601` calcule `$galerie_ouverte`. L'heure du conteneur est en UTC, donc minuit à Paris le 25 décembre 2026 correspond à `2026-12-24T23:00` UTC. Tant que la galerie est fermée, toutes les adresses (pages, images, .glb, JSON, adresses inconnues, `/oeuvres/`) reçoivent la page d'attente `/attente/index.html`, avec un code 200 et sans redirection visible, plus les en-têtes `X-Robots-Tag: noindex, nofollow` et `Cache-Control: no-store`. Restent servis normalement : `/attente/`, `/favicon` et `/version.txt` (le kanban Spec to prod y lit le commit publié). À l'heure dite, nginx sert le site normalement, sans redéploiement.
- La page d'attente vit dans `site/public/attente/` (copiée telle quelle dans `dist/attente/`). Ses chemins sont absolus, car elle est servie sous n'importe quelle adresse. Quand le compte à rebours arrive à zéro, elle affiche « La galerie est ouverte » puis recharge vers `/`. Si l'horloge du visiteur avance sur celle du serveur, elle retente au plus une fois toutes les 30 secondes (mémorisé dans sessionStorage).
- `deploy/deployer.sh` refuse de publier si `dist/attente/` manque.

Tester le verrou (Docker lancé, rien n'est déployé) :

    sh tests/test-ouverture.sh

Le script démarre deux conteneurs nginx locaux avec la configuration de prod : l'un avec l'heure réelle, l'autre où la date est lue dans un en-tête de test, pour essayer une date passée et une date future. Il vérifie avec curl que `/`, `/nimporte-quoi` et `/assets/test.jpg` renvoient la page d'attente avant l'ouverture, que `/attente/fond-galerie.webp` reste accessible, et qu'après l'ouverture `/` renvoie le vrai site.

## Organisation

- site : sources du site (Vite + Three.js) ; site/public est copié tel quel, dont site/public/attente (page d'attente avant l'ouverture).
- outils : scripts Node (`node outils/generer-demo.mjs` régénère le catalogue de démo de site/public/demo).
- deploy : docker compose, nginx (dont le verrou d'ouverture de la prod) et script de déploiement.
- tests : tests Vitest, et tests/test-ouverture.sh pour le verrou nginx (Docker).
- docs/mvp : spec et tickets du MVP.
