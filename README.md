# Briauthé : galerie immersive 3D

Galerie 3D visitable dans le navigateur (desktop et mobile), offerte pour le 25 décembre 2026.
Une salle par dossier Google Drive, synchronisation hebdomadaire des nouvelles oeuvres.

Adresses : prod https://briauthé.fr (xn--briauth-hya.fr), préprod https://preprod.briauthé.fr (preprod.xn--briauth-hya.fr).
Serveur : VPS OVH, dossier /srv/briauthe-preprod et /srv/briauthe-prod, nginx derrière Traefik (Coolify), certificats Let's Encrypt automatiques.

## Ajouter une oeuvre (sans toucher au code)

1. Dans le dossier Drive de la galerie, ouvrir le sous-dossier de la salle (ex. `02 - Emotions`).
   Pour une nouvelle salle : créer un sous-dossier. Le préfixe `01 - `, `02 - `… fixe l'ordre des portes et n'est pas affiché.
2. Y déposer l'image : JPG, PNG, WEBP ou HEIC (photo d'iPhone). Le reste est ignoré sans erreur.
3. Titre affiché : la **description** du fichier dans Drive (clic droit > Informations sur le fichier > Description).
   Sans description, c'est le nom du fichier, sans l'extension, tirets et _ remplacés par des espaces.
4. L'oeuvre apparaît au plus tard le lundi suivant à 6 h, avec la pastille « Nouveau » pendant 14 jours.
   Pour ne pas attendre : relancer la synchro (ci-dessous).

Retirer une oeuvre : la supprimer du dossier (ou la sortir du dossier de la galerie). Elle disparaît à la synchro suivante.
Changer la dédicace de l'accueil : modifier `site/public/dedicace.txt` (une ligne vide = nouveau paragraphe), puis déployer.

## Relancer la synchro

Sur GitHub : onglet **Actions** > **Synchro Drive** > **Run workflow**. Compter 1 à 5 minutes.
La page du run affiche le résumé : oeuvres ajoutées, modifiées, retirées.

Ce que fait le run (`.github/workflows/synchro-drive.yml`) : il récupère l'état publié en prod, ne retélécharge que les
images nouvelles ou modifiées, puis publie en préprod puis en prod avec une bascule d'un coup
(`oeuvres.new` → `oeuvres`, l'ancienne version reste dans `oeuvres.old`).

À la main depuis un poste (il faut `.env`, voir `.env.exemple`, et l'accès SSH au serveur) :

    sh deploy/oeuvres.sh recuperer preprod ./oeuvres
    node outils/synchro-drive.mjs --sortie ./oeuvres
    sh deploy/oeuvres.sh publier preprod ./oeuvres

## Si ça casse

- **Le run « Synchro Drive » est rouge** : rien n'a été remplacé, la galerie en ligne garde la version d'avant.
  Ouvrir le run et lire l'étape en rouge :
  - « GOOGLE_COMPTE_SERVICE_JSON est vide » ou « DRIVE_DOSSIER_RACINE est vide » : le secret ou la variable GitHub manque
    (Settings > Secrets and variables > Actions).
  - « Aucune salle trouvée » : le dossier racine n'est plus partagé avec le compte de service (en Lecteur),
    ou il n'a plus de sous-dossier contenant des images.
  - « Image illisible, ignorée » (le run reste vert) : un fichier abîmé ; le remplacer dans Drive.
  - Erreur SSH : le serveur ne répond pas ou la clé `SSH_CLE_PRIVEE` a changé.
  Une fois corrigé : relancer avec **Run workflow**.
- **Une nouvelle oeuvre n'apparaît pas** : vérifier qu'elle est dans un sous-dossier (pas à la racine), dans un format accepté,
  et que le dernier run est vert. Le catalogue n'est jamais mis en cache : recharger la page suffit.
- **Revenir à la version d'avant des oeuvres** : sur le serveur, dans `/srv/briauthe-<env>`, échanger `oeuvres` et `oeuvres.old`
  (`mv oeuvres oeuvres.tmp && mv oeuvres.old oeuvres && mv oeuvres.tmp oeuvres.old`), puis `sudo docker restart briauthe-<env>`.
  Même principe pour le site avec `site` et `site.old`.
- **La 3D ne s'ouvre pas sur un appareil** : la galerie propose d'elle-même la vue en liste ; le lien « Voir en liste »
  de l'accueil marche partout.

## Travailler en local

Il faut Node 22 (ou plus récent).

    npm ci
    npm run dev      # site en direct sur http://localhost:5173 (catalogue de démo si /oeuvres/ est absent)
    npm test         # tests Vitest
    npm run build    # site construit dans dist/

## Déployer

    sh deploy/deployer.sh preprod
    sh deploy/deployer.sh prod

Le script construit le site (`npm ci && npm run build`), écrit `dist/version.txt`, puis publie `dist/`.
En régime normal, le déploiement est lancé par le kanban Spec to prod (voir .github/workflows/spec-to-prod.yml).

Sur le serveur, `/srv/briauthe-<env>/oeuvres` (images et catalogue venus de Drive) est servi sous `/oeuvres/`, en lecture seule ; le déploiement du site n'y touche jamais.

## Organisation

- site : sources du site (Vite + Three.js) ; site/public est copié tel quel (dédicace, image de partage, icône, démo).
- outils : scripts Node (`synchro-drive.mjs` ; `generer-demo.mjs` régénère la démo ; `generer-partage.mjs` l'image d'aperçu).
- deploy : docker compose, nginx, `deployer.sh` (site) et `oeuvres.sh` (oeuvres).
- docs/mvp : spec, tickets, recette (`recette.md`) et rapports.
