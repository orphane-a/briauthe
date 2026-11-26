#!/bin/sh
# Publie le dossier site/ sur la préprod ou la prod du VPS OVH.
# Usage (depuis la racine du dépôt) :
#   sh deploy/deployer.sh preprod   -> https://preprod.briauthé.fr (non indexée)
#   sh deploy/deployer.sh prod      -> https://briauthé.fr (demande confirmation, ou --oui)
set -e
SERVEUR="ubuntu@148.113.144.242"
ENV="$1"

case "$ENV" in
  preprod) URL="https://preprod.briauthé.fr" ;;
  prod)    URL="https://briauthé.fr" ;;
  *) echo "Usage : sh deploy/deployer.sh preprod|prod"; exit 1 ;;
esac
DOSSIER="/srv/briauthe-$ENV"
cd "$(dirname "$0")/.."

# Dossier à publier : le site tel quel (une étape de build viendra avec la galerie 3D).
rm -rf public && mkdir public && cp -R site/. public/
# Version publiée, lue par le kanban Spec to prod pour vérifier la mise en ligne.
git rev-parse HEAD > public/version.txt 2>/dev/null || echo "local" > public/version.txt

if [ "$ENV" = "prod" ] && [ "$2" != "--oui" ]; then
  printf "Publier sur le site PUBLIC %s ? Tape OUI pour confirmer : " "$URL"
  read -r REPONSE
  [ "$REPONSE" = "OUI" ] || { echo "Annulé, rien n'a été publié."; exit 1; }
fi

# 1. Dossiers sur le serveur
ssh "$SERVEUR" "sudo mkdir -p $DOSSIER/site.new && sudo chown ubuntu:ubuntu $DOSSIER $DOSSIER/site.new"

# 2. Envoi des fichiers, puis bascule d'un coup (l'ancienne version est gardée dans site.old)
tar -czf - -C public . | ssh "$SERVEUR" "tar -xzf - -C $DOSSIER/site.new && rm -rf $DOSSIER/site.old && { [ -d $DOSSIER/site ] && mv $DOSSIER/site $DOSSIER/site.old || true; } && mv $DOSSIER/site.new $DOSSIER/site && chmod -R a+rX $DOSSIER/site"

# 3. Configuration Docker + Nginx, puis (re)démarrage
scp "deploy/docker-compose.$ENV.yml" "$SERVEUR:$DOSSIER/docker-compose.yml"
scp "deploy/nginx.$ENV.conf" "$SERVEUR:$DOSSIER/nginx.conf"
ssh "$SERVEUR" "cd $DOSSIER && sudo docker compose -p briauthe-$ENV up -d --force-recreate && sleep 2 && sudo docker exec briauthe-$ENV nginx -t"

echo "Publié sur $URL"
