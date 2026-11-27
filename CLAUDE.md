# Briauthé : consignes pour Claude Code

Galerie d'art 3D visitable dans le navigateur (ordinateur et téléphone), offerte le 25 décembre 2026.
Chaque sous-dossier d'un dossier Google Drive devient une salle ; chaque image du dossier devient une oeuvre accrochée au mur.

Lire avant de coder : `docs/mvp/spec.md` (ce qu'on construit) et `docs/mvp/tickets.md` (l'ordre de travail).

## Pile technique (ne pas en changer sans le demander)

- Vite + Three.js en JavaScript (modules ES), sans framework d'interface. Pas de TypeScript.
- Site 100 % statique : `npm run build` produit `dist/`, servi par nginx.
- Synchro Drive : script Node 22 `outils/synchro-drive.mjs` (googleapis + sharp), lancé par une GitHub Action hebdomadaire.
- Tests : Vitest pour la logique (agencement des salles, lecture du catalogue, synchro). Pas de test sur le rendu 3D lui-même.

## Organisation

- `site/` : sources du site (index.html, src/, styles). Point d'entrée Vite.
- `site/public/` : fichiers copiés tels quels (icône, catalogue de démo).
- `outils/` : scripts Node (synchro Drive).
- `deploy/` : docker compose, nginx, `deployer.sh`. `.github/workflows/` : pipelines.
- `docs/mvp/` : spec et tickets.

## Règles

- Textes visibles en français, ton simple et chaleureux. Code et commentaires en français aussi (comme l'existant).
- Couleurs de la marque : anthracite #2B2D31, crème #F4F1EC, gris clair #D9DBDE, bordeaux #6D1A2B. Titres en serif (Georgia), texte en system-ui.
- Le téléphone compte autant que l'ordinateur : tester chaque écran en 375 px de large et au doigt.
- Budget : première salle affichée en moins de 4 s en 4G ; 60 i/s sur ordinateur, 30 i/s minimum sur un téléphone moyen.
- Les images des oeuvres ne vont JAMAIS dans git. Elles vivent sur le serveur dans `/srv/briauthe-<env>/oeuvres`, servies sous `/oeuvres/`.
- Aucun secret dans le dépôt (il est public) : la clé du compte de service Google est un secret GitHub (`GOOGLE_COMPTE_SERVICE_JSON`), et l'identifiant du dossier Drive une variable GitHub (`DRIVE_DOSSIER_RACINE`). En local, les deux sont dans `.env`, jamais commité.
- `dist/version.txt` (servi sous `/version.txt`) doit rester produit par `deploy/deployer.sh` : le kanban s'en sert pour vérifier la mise en ligne.
- Ne jamais lancer `deployer.sh prod` soi-même : la prod passe par le kanban Spec to prod.
- Une branche `claude/<sujet>` par ticket, petits commits, `npm test` et `npm run build` verts avant de rendre la main.
