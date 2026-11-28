#!/bin/sh
# Construit le site (Vite) et publie dist/ sur la préprod ou la prod du VPS OVH.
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

# Construction du site : dist/ est recréé à chaque fois.
npm ci
npm run build
# Version publiée, lue par le kanban Spec to prod pour vérifier la mise en ligne (servie sous /version.txt).
git rev-parse HEAD > dist/version.txt 2>/dev/null || echo "local" > dist/version.txt
# Même dist/ pour la préprod et la prod. La page d'attente (site/public/attente) doit y être :
# en prod, le verrou d'ouverture de nginx la sert à la place de tout le site jusqu'au 25 décembre.
[ -f dist/attente/index.html ] && [ -f dist/attente/fond-galerie.webp ] || { echo "Page d'attente absente de dist/attente, rien n'a été publié."; exit 1; }

if [ "$ENV" = "prod" ] && [ "$2" != "--oui" ]; then
  printf "Publier sur le site PUBLIC %s ? Tape OUI pour confirmer : " "$URL"
  read -r REPONSE
  [ "$REPONSE" = "OUI" ] || { echo "Annulé, rien n'a été publié."; exit 1; }
fi

# 1. Dossiers sur le serveur (oeuvres/ est rempli par la synchro Drive, jamais par ce script)
ssh "$SERVEUR" "sudo mkdir -p $DOSSIER/site.new $DOSSIER/oeuvres && sudo chown ubuntu:ubuntu $DOSSIER $DOSSIER/site.new $DOSSIER/oeuvres"

# 2. Envoi des fichiers, puis bascule d'un coup (l'ancienne version est gardée dans site.old)
tar -czf - -C dist . | ssh "$SERVEUR" "tar -xzf - -C $DOSSIER/site.new && rm -rf $DOSSIER/site.old && { [ -d $DOSSIER/site ] && mv $DOSSIER/site $DOSSIER/site.old || true; } && mv $DOSSIER/site.new $DOSSIER/site && chmod -R a+rX $DOSSIER/site"

# 3. Configuration Docker + Nginx, puis (re)démarrage
scp "deploy/docker-compose.$ENV.yml" "$SERVEUR:$DOSSIER/docker-compose.yml"
scp "deploy/nginx.$ENV.conf" "$SERVEUR:$DOSSIER/nginx.conf"
ssh "$SERVEUR" "cd $DOSSIER && sudo docker compose -p briauthe-$ENV up -d --force-recreate && sleep 2 && sudo docker exec briauthe-$ENV nginx -t"

echo "Publié sur $URL"
