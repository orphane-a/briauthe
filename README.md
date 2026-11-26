# Briauthé : galerie immersive 3D

Galerie 3D visitable dans le navigateur (desktop et mobile), offerte pour le 25 décembre 2026.
Une salle par dossier Google Drive, synchronisation hebdomadaire des nouvelles oeuvres.

Adresses : prod https://briauthé.fr (xn--briauth-hya.fr), préprod https://preprod.briauthé.fr (preprod.xn--briauth-hya.fr).
Serveur : VPS OVH, dossier /srv/briauthe-preprod et /srv/briauthe-prod, nginx derrière Traefik (Coolify), certificats Let's Encrypt automatiques.

## Déployer

    sh deploy/deployer.sh preprod
    sh deploy/deployer.sh prod

En régime normal, le déploiement est lancé par le kanban Spec to prod (voir .github/workflows/spec-to-prod.yml).

## Organisation

- site : le site publié (pour l'instant une page d'attente, la galerie 3D arrive).
- deploy : docker compose, nginx et script de déploiement.
