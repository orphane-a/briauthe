# Briauthé : recette finale (ticket 11)

Recette faite le 27 novembre 2026 sur la préprod https://preprod.briauthé.fr, avec les vraies oeuvres du Drive
(3 salles : Bleu 4, Emotions 7, Fête 4, soit 15 oeuvres).

Légende : ✅ vérifié · ⏳ à faire sur un vrai appareil (Claude Code n'a pas d'iPhone, d'Android ni de Firefox) · ❌ anomalie.

## Grille : navigateurs de la spec §9 × les 5 étapes du parcours

| Étape | Chrome ordinateur | Firefox ordinateur | Chrome Android | Chrome iPhone | Safari iPhone |
|---|---|---|---|---|---|
| 1. Accueil (dédicace, Entrer, Voir en liste) | ✅ | ⏳ | ✅ émulé 375 px | ⏳ | ⏳ |
| 2. Hall (une porte par salle, la plus récente en bordeaux) | ✅ | ⏳ | ✅ émulé 375 px | ⏳ | ⏳ |
| 3. Salle (oeuvres au mur, cartels, porte de retour) | ✅ | ⏳ | ✅ émulé 375 px | ⏳ | ⏳ |
| 4. Oeuvre en grand (titre, date, précédente / suivante, fermer) | ✅ | ⏳ | ✅ émulé 375 px | ⏳ | ⏳ |
| 5. Nouveautés (pastille « Nouveau » moins de 14 jours) | ✅ | ⏳ | ✅ émulé 375 px | ⏳ | ⏳ |
| Vue à plat (liste par salle, vue en grand) | ✅ | ⏳ | ✅ émulé 375 px | ⏳ | ⏳ |

« Émulé 375 px » : Chromium en taille téléphone avec écran tactile simulé (joystick affiché, aide « touche le sol »).
Ça ne remplace pas un vrai téléphone : le joystick au doigt, le pincement bloqué et le portrait / paysage
restent à vérifier en main propre.

### Pour remplir les ⏳ (5 minutes par appareil)

Ouvrir https://preprod.briauthé.fr puis : lire l'accueil → Entrer → passer une porte → toucher une oeuvre →
flèches suivante / précédente → fermer (on doit revenir au même endroit) → bouton en haut à droite (liste) →
Visiter en 3D → revenir au hall par la porte « Hall ». Noter ✅ ou ❌ avec une capture.

## Autres vérifications

| Point | Résultat |
|---|---|
| Lighthouse mobile, accueil préprod | ✅ performance 91, accessibilité 100, bonnes pratiques 100 (rapport : `rapports/lighthouse-accueil-mobile.report.html`) |
| SEO Lighthouse | 63 en préprod, normal : la préprod est volontairement `noindex` |
| Préprod non indexée | ✅ en-tête `X-Robots-Tag: noindex, nofollow` et `robots.txt` qui interdit tout |
| Manifeste de synchro non servi | ✅ `/oeuvres/.manifeste.json` répond 404 |
| Mémoire des textures libérée en quittant une salle | ✅ 23 textures en salle → 1 dans le hall |
| Passage hall vers salle sans fondu (ticket 106) | ✅ émulé (Chrome ordinateur et 375 px, démo) : toutes les salles sont construites dès l'entrée, avec leurs miniatures ; derrière chaque arche on voit la vraie salle, jamais de décor factice. On marche à travers l'arche et le sas, sans écran noir, regard conservé. `briautheDev.memoire()` en développement (démo, 31 oeuvres) : entrée → 3 pièces, 31 textures d'oeuvres (miniatures) ; près de l'arche Aquarelles → 37 (bonne taille d'Aquarelles en plus) ; retour au milieu du hall → 31 (les bonnes tailles sont libérées). ⏳ à refaire sur la préprod avec les vraies salles |
| Pas d'erreur dans la console | ✅ (Chrome ordinateur, préprod) |
| Vraie synchro Drive → préprod | ✅ 15 oeuvres ajoutées, puis relance : 15 inchangées (rien de retéléchargé) |
| Vraie synchro Drive → prod | ⏳ au premier passage du ticket en prod (kanban), puis chaque lundi |

## Anomalies

| # | Anomalie | Statut |
|---|---|---|
| 1 | Une image gardée en file d'attente restait grise après un changement de salle | Corrigée (ticket 10) |
| 2 | Titres tirés des noms de fichiers d'essai (« lera ginzburg ivBZbT1yQYE unsplash ») | À faire par Anne dans Drive : renommer les fichiers ou remplir leur description |
| 3 | Texte de la dédicace provisoire (écrit par Claude) | À remplacer par Anne dans `site/public/dedicace.txt` |
| 4 | Le workflow « Synchro Drive » ne peut être lancé à la main qu'une fois présent sur `main` (règle GitHub) | Normal : disponible après la mise en prod |
