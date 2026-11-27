# Briauthé : spécification du MVP

Échéance : en ligne sur https://briauthé.fr le **20 décembre 2026** (5 jours de marge avant le 25).

## 1. L'idée en une phrase

Un lien qu'on offre à Noël : on l'ouvre, on entre dans une galerie 3D où sont accrochées les oeuvres, rangées par salle, et la galerie s'enrichit toute seule chaque semaine.

## 2. Qui l'utilise

- **La personne qui reçoit le cadeau** : pas forcément à l'aise avec la technique, ouvre le lien surtout sur son téléphone. Elle doit comprendre comment se déplacer en moins de 10 secondes, sans lire de mode d'emploi.
- **Ses proches** : visitent depuis un ordinateur ou un téléphone, une ou deux fois.
- **Anne (administration)** : ajoute des images dans Google Drive. Ne touche jamais au code pour ajouter une oeuvre.

## 3. Parcours

1. **Accueil** : écran plein, nom « Briauthé », un mot de dédicace (texte à fournir), bouton « Entrer dans la galerie ». Le chargement de la 3D commence pendant que l'écran s'affiche.
2. **Hall d'entrée** : une pièce avec une porte par salle, le nom de la salle écrit au-dessus de la porte, la plus récente mise en avant.
3. **Salle** : murs, sol, éclairage doux ; les oeuvres accrochées à hauteur d'yeux, espacées régulièrement, avec un petit cartel (titre). Une porte ramène au hall.
4. **Oeuvre** : un clic ou un toucher sur une oeuvre la montre en grand, à plat, au-dessus de la 3D, avec son titre, sa date d'ajout, et les flèches précédente / suivante. Fermer ramène exactement au même endroit.
5. **Nouveautés** : les oeuvres ajoutées depuis moins de 14 jours portent une pastille « Nouveau » sur leur cartel.

## 4. Déplacement

| | Ordinateur | Téléphone |
|---|---|---|
| Regarder | glisser à la souris (pas de verrouillage du pointeur obligatoire) | glisser un doigt |
| Avancer | flèches ou ZQSD/WASD | joystick virtuel en bas à gauche |
| Aller vers un point | double-clic au sol | toucher le sol |
| Changer de salle | passer la porte ou cliquer dessus | toucher la porte |

- Collisions avec les murs : on ne traverse rien.
- Une aide discrète s'affiche la première fois (« Glisse pour regarder, touche le sol pour avancer »), puis disparaît.

## 5. Les salles

- Une salle = un sous-dossier direct du dossier Drive racine. Nom de la salle = nom du dossier (un préfixe numérique `01 - ` sert à l'ordre et n'est pas affiché).
- La taille de la salle s'adapte au nombre d'oeuvres : rectangle dont les murs sont remplis de gauche à droite, 1,5 m d'espace minimum entre deux oeuvres ; au-delà de 40 oeuvres, la salle s'allonge en couloir.
- Taille de chaque oeuvre : proportions de l'image respectées, côté le plus long 1,2 m par défaut.
- Titre d'une oeuvre = description du fichier dans Drive si elle existe, sinon nom du fichier sans extension (tirets et underscores remplacés par des espaces).
- Formats acceptés : JPG, PNG, WEBP, HEIC. Le reste est ignoré sans erreur.

## 6. Synchronisation Google Drive

- Dossier racine : son identifiant est dans la variable GitHub `DRIVE_DOSSIER_RACINE` (et dans `.env` en local). Il ne doit jamais être écrit dans le dépôt, qui est public. Ses sous-dossiers sont les salles.
- Accès : un compte de service Google, avec lequel le dossier racine est partagé en lecture seule.
- Lancement : chaque lundi à 6 h (heure de Paris) par une GitHub Action, et à la demande (bouton « Run workflow »).
- Pour chaque image nouvelle ou modifiée (comparaison par identifiant Drive + somme md5) :
  - variantes WEBP : 2048 px (ordinateur), 1024 px (téléphone), 256 px (miniature) ;
  - rotation EXIF appliquée, métadonnées supprimées (pas de localisation GPS publiée).
- Image supprimée ou déplacée dans Drive : retirée de la galerie à la synchro suivante.
- Le script produit `oeuvres/catalogue.json` (format ci-dessous) et les images, puis les envoie sur le serveur, en préprod puis en prod. Aucun redéploiement du site n'est nécessaire.
- Si la synchro échoue, rien n'est remplacé sur le serveur (on garde l'ancienne version) et l'Action échoue en rouge.

Format du catalogue :

```json
{
  "genere_le": "2026-12-14T06:00:00+01:00",
  "salles": [
    {
      "id": "aquarelles",
      "nom": "Aquarelles",
      "oeuvres": [
        {
          "id": "1AbC...",
          "titre": "Le port au matin",
          "ajoutee_le": "2026-12-10",
          "largeur": 3000, "hauteur": 2000,
          "images": { "grand": "aquarelles/1AbC-2048.webp", "moyen": "aquarelles/1AbC-1024.webp", "mini": "aquarelles/1AbC-256.webp" }
        }
      ]
    }
  ]
}
```

## 7. Performance et robustesse

- On ne charge que les images de la salle où l'on est (miniatures d'abord, puis la bonne taille). La salle suivante se précharge quand on approche de sa porte.
- Téléphone : images « moyen », pas d'ombres portées en temps réel, résolution de rendu limitée à 2× l'écran.
- Ordinateur sans WebGL ou téléphone trop faible : on bascule sur une **vue galerie à plat** (grille de miniatures par salle, même vue oeuvre en grand). Lien « Voir en liste » toujours disponible depuis l'accueil.
- Le site marche hors de toute dépendance externe à l'exécution (pas de CDN, pas de traceur, pas de cookie).

## 8. Hors périmètre du MVP

Comptes, commentaires, son, multi-joueur, réalité virtuelle, panneau d'administration, partage sur les réseaux, traduction, vente.

## 9. Définition de « terminé »

- Les 5 étapes du parcours fonctionnent sur Chrome et Safari (iPhone), Chrome (Android), Firefox et Chrome (ordinateur).
- Ajouter une image dans Drive puis lancer la synchro la fait apparaître en préprod et en prod sans toucher au code.
- Lighthouse mobile sur l'accueil : performance ≥ 80, accessibilité ≥ 90.
- La préprod n'est pas indexée par les moteurs de recherche.
