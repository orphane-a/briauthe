# Briauthé : tickets du MVP

À créer dans le kanban Spec to prod, dans cet ordre. Chaque ticket = une branche `claude/...`, une préprod, une validation par Anne, puis la prod.
Les tickets 2 à 6 travaillent sur un catalogue de démo ; le vrai Drive arrive aux tickets 7 et 8 (ils peuvent avancer en parallèle dès que la partie « À fournir » est prête).

Calendrier visé : tickets 1-3 semaine du 30 nov., 4-6 semaine du 7 déc., 7-9 et 9 bis semaine du 14 déc., 10-11 du 17 au 20 déc.

---

## 1. Socle Vite + Three.js et build au déploiement

**Objectif** : le site devient un projet Vite ; le déploiement construit le site au lieu de copier `site/`.

Critères d'acceptation :
- `package.json` avec `npm run dev`, `npm run build`, `npm test` ; Three.js et Vite en versions fixes.
- `site/index.html` affiche une scène Three.js minimale (sol + lumière) aux couleurs de la marque.
- `deploy/deployer.sh` lance `npm ci && npm run build` et publie `dist/` ; `version.txt` toujours produit.
- La GitHub Action « Spec to prod » installe Node avant de déployer (déjà le cas) et le build passe.
- nginx : `/oeuvres/` servi depuis `/srv/briauthe-<env>/oeuvres` (volume en lecture seule) ; préprod avec `X-Robots-Tag: noindex`.

## 2. Catalogue de démo et salle générée

**Objectif** : une salle 3D construite à partir d'un `catalogue.json`.

Critères d'acceptation :
- `site/public/demo/catalogue.json` avec 2 salles (6 et 25 oeuvres) et des images libres de droits ou générées, légères.
- Module `agencement.js` (pur, testé) : donne la taille de la salle et la position de chaque oeuvre selon les règles de la spec §5.
- Murs, sol, plafond, éclairage doux ; oeuvres dans un cadre fin, cartel avec titre.
- Paramètre `?catalogue=demo` pour forcer la démo ; sinon on lit `/oeuvres/catalogue.json`, avec repli sur la démo si absent.

## 3. Déplacement sur ordinateur

Critères d'acceptation :
- Regarder en glissant la souris, avancer au clavier (flèches, ZQSD et WASD), double-clic au sol pour s'y rendre en douceur.
- Collisions avec les murs.
- Bulle d'aide à la première visite (mémorisée dans le navigateur, avec try/catch).

## 4. Déplacement sur téléphone

Critères d'acceptation :
- Joystick virtuel bas gauche, glisser pour regarder, toucher le sol pour avancer.
- Pas de zoom ni de défilement de la page par erreur ; marche en portrait et paysage.
- Testé sur iPhone Safari et Android Chrome (captures dans le ticket).

## 5. Vue oeuvre en grand

Critères d'acceptation :
- Clic ou toucher sur une oeuvre : affichage plein écran en 2D, titre, date d'ajout, précédent / suivant, fermer (bouton, Échap, glisser vers le bas).
- Retour exact à la position et à l'orientation d'avant.
- Pastille « Nouveau » si ajoutée il y a moins de 14 jours.
- Accessible au clavier, textes alternatifs = titres.

## 6. Hall d'entrée et passage entre salles

Critères d'acceptation :
- Hall avec une porte par salle, nom au-dessus, ordre du catalogue.
- Passer la porte (ou la toucher) charge la salle avec un court fondu ; porte de retour vers le hall dans chaque salle.
- Seules les images de la salle courante sont chargées ; préchargement à l'approche d'une porte.
- L'adresse reflète la salle (`#salle=aquarelles`) : un lien partagé ouvre directement la bonne salle.

## 7. Script de synchro Google Drive

**Objectif** : `node outils/synchro-drive.mjs --sortie ./oeuvres` produit le catalogue et les images depuis Drive.

Critères d'acceptation :
- Authentification par compte de service (variable `GOOGLE_COMPTE_SERVICE_JSON`), dossier racine par `DRIVE_DOSSIER_RACINE` ; en local, ces deux valeurs sont lues dans `.env` (jamais commité), avec un `.env.exemple` sans valeurs réelles.
- Règles de nommage, formats, variantes WEBP, EXIF et suppression des métadonnées comme dans la spec §5-6.
- Incrémental : un fichier inchangé (même md5) n'est ni retéléchargé ni recalculé (manifeste `oeuvres/.manifeste.json`).
- Tests Vitest avec un faux client Drive : ajout, modification, suppression, fichier non image ignoré.

## 8. Synchro hebdomadaire et publication des oeuvres

Critères d'acceptation :
- `.github/workflows/synchro-drive.yml` : chaque lundi 6 h Paris (`cron: "0 5 * * 1"`) et `workflow_dispatch`.
- Récupère l'état actuel depuis le serveur, lance la synchro, envoie le résultat en préprod puis en prod avec une bascule d'un coup (`oeuvres.new` → `oeuvres`, ancienne gardée dans `oeuvres.old`), comme `deployer.sh`.
- En cas d'erreur, rien n'est remplacé et le run est rouge.
- Résumé dans le run : nombre d'oeuvres ajoutées, modifiées, retirées.

## 9. Accueil cadeau et vue à plat

Critères d'acceptation :
- Écran d'accueil (spec §3.1) avec la dédicace lue depuis `site/public/dedicace.txt`, mis en page d'après la maquette « 01 Accueil » (voir ticket 9 bis pour les polices et l'illustration).
- Écran de chargement avec progression réelle.
- Vue à plat (grille par salle) si WebGL absent ou si on clique « Voir en liste » ; réutilise la vue oeuvre en grand.
- Balises de partage (titre, description, image) pour un aperçu propre quand on envoie le lien par message.

## 9 bis. Habillage d'après les maquettes

**Objectif** : l'interface par-dessus la 3D reprend les maquettes « Briauthé : maquettes de la galerie immersive 3D » (5 écrans : accueil, hall, salle, oeuvre en grand, hall mobile). Le lien des maquettes n'est pas écrit ici car le dépôt est public : le demander à Anne.
À faire avant le ticket 10, pour que les mesures de performance portent sur le rendu final.

Critères d'acceptation :
- Polices Cormorant Garamond (titres) et Inter (texte) hébergées sur le site (woff2 dans `site/public/`, pas de Google Fonts : spec §7), avec repli Georgia / system-ui.
- Hall et salle : en-tête (nom Briauthé, nom de la salle, « Salle 1 sur 3 »), bouton « Retour au hall », boutons ronds Aide et Plein écran, barre du bas (nombre d'oeuvres, salle suivante), lien « Voir en grille » vers la vue à plat.
- Plan du hall en bas à gauche avec la position du visiteur.
- Cartel au survol ou au toucher d'une oeuvre : titre, « Cliquer pour agrandir ».
- Vue oeuvre en grand : oeuvre dans un passe-partout crème, fond flouté bordeaux, titre en serif, position dans la salle (« 3 sur 8 »), date d'ajout et pastille « Nouveau » (spec §3.5), boutons précédent / suivant / fermer.
- Mobile (375 px) : bouton « Salles » qui ouvre la liste des salles, joystick et aides de la maquette « 05 Hall (mobile) ».
- Illustration de l'artiste et bulles de texte sur l'accueil et le hall, si Anne fournit les images (sinon on s'en passe).
- Contrastes 4.5:1 minimum, cibles tactiles de 44 px minimum.

Décisions d'Anne (27 nov.) :
- Pas de bouton « Activer le son » (le son est hors MVP, spec §8).
- Pas de champs « Technique » ni « Année » dans la vue oeuvre : à voir plus tard, en évolution.
- Pas de texte « Environ 10 secondes de chargement en 4G » sur l'accueil.
- Le hall s'adapte au nombre de dossiers du Drive : une porte par salle (comme au ticket 6), quel que soit leur nombre. On reprend le style de la maquette (nom de la salle au-dessus de la porte, nombre d'oeuvres), pas sa forme fixe à 3 passages. Le plan du hall et la bulle de l'artiste (« N salles à découvrir ») suivent aussi ce nombre.

## 10. Performance et finitions mobiles

Critères d'acceptation :
- Budgets de la spec §7 tenus ; Lighthouse mobile accueil : performance ≥ 80, accessibilité ≥ 90 (rapport joint).
- Réglages téléphone : textures « moyen », pas d'ombres temps réel, pixel ratio ≤ 2.
- Libération de la mémoire des textures quand on quitte une salle.

## 11. Recette finale

Critères d'acceptation :
- Grille de test remplie (navigateurs de la spec §9 × les 5 étapes du parcours), anomalies corrigées ou listées.
- Vraie synchro avec le vrai Drive, vérifiée en préprod puis en prod.
- README mis à jour : comment ajouter une oeuvre, comment relancer la synchro, quoi faire si ça casse.
