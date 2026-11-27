# Briauthé : ce qu'Anne doit fournir (Claude Code ne peut pas le faire)

## Avant le ticket 7 (synchro Drive)

1. **Dossier Drive racine** : fourni (identifiant à mettre seulement dans la variable GitHub ci-dessous et dans `.env` en local, jamais dans le dépôt public). Vérifier qu'il contient un sous-dossier par salle (`01 - Aquarelles`, `02 - Portraits`...), avec les images dedans.
2. **Compte de service Google** (console.cloud.google.com) :
   - créer un projet, activer « Google Drive API » ;
   - créer un compte de service, générer une clé JSON ;
   - partager le dossier racine avec l'adresse du compte de service, en **Lecteur**.
3. **Secrets GitHub** du dépôt `orphane-a/briauthe` (Settings > Secrets and variables > Actions) :
   - secret `GOOGLE_COMPTE_SERVICE_JSON` : tout le contenu du fichier JSON ;
   - variable `DRIVE_DOSSIER_RACINE` : l'identifiant du dossier (la fin de son adresse, après `folders/`, sans `?usp=sharing`).
   - (`SSH_CLE_PRIVEE` et `SSH_HOTE_CONNU` existent déjà pour le déploiement.)
4. **Sur le serveur** : rien à faire, le ticket 8 crée `/srv/briauthe-<env>/oeuvres`.

## Avant le ticket 9 (accueil)

5. **Le texte de dédicace** (2 à 4 lignes) et, si souhaité, le prénom de la personne.
6. Une image pour l'aperçu de partage (sinon Claude en génère une à partir d'une oeuvre).

## À trancher (des choix par défaut sont dans la spec, à changer si besoin)

- Titre des oeuvres : description Drive, sinon nom de fichier. OK ?
- Pastille « Nouveau » pendant 14 jours. OK ?
- Synchro le lundi à 6 h. OK ?
- Faut-il un mot de passe pour entrer (galerie privée) ? Par défaut : non, le lien suffit.
- Les oeuvres sont-elles toutes publiables (droits, personnes reconnaissables) ? À vérifier avant la prod.
