#!/bin/sh
# Échange des oeuvres (images + catalogue venus de Drive) avec le serveur OVH (ticket 8).
# Usage (depuis la racine du dépôt) :
#   sh deploy/oeuvres.sh recuperer prod ./oeuvres   -> copie l'état publié (manifeste compris) dans ./oeuvres
#   sh deploy/oeuvres.sh publier preprod ./oeuvres  -> envoie ./oeuvres puis bascule d'un coup
#
# Publication : envoi dans oeuvres.new, vérification, puis bascule oeuvres.new -> oeuvres
# (l'ancienne version est gardée dans oeuvres.old), comme deploy/deployer.sh pour le site.
# Si quelque chose échoue avant la bascule, la version en ligne n'est pas touchée.
set -e
SERVEUR="${SERVEUR:-ubuntu@148.113.144.242}"
ACTION="$1"
ENV="$2"
LOCAL="$3"

case "$ENV" in
  preprod|prod) ;;
  *) echo "Usage : sh deploy/oeuvres.sh recuperer|publier preprod|prod <dossier>"; exit 1 ;;
esac
[ -n "$LOCAL" ] || { echo "Il manque le dossier local (ex. ./oeuvres)."; exit 1; }
DOSSIER="/srv/briauthe-$ENV"

case "$ACTION" in
  recuperer)
    mkdir -p "$LOCAL"
    # Dossier absent (premier lancement) : archive vide, la synchro repartira de zéro.
    ssh "$SERVEUR" "if [ -d $DOSSIER/oeuvres ]; then tar -cf - -C $DOSSIER/oeuvres .; else tar -cf - -T /dev/null; fi" \
      | tar -xf - -C "$LOCAL"
    echo "État de $ENV récupéré dans $LOCAL"
    ;;

  publier)
    # Garde-fou : on ne publie jamais un dossier sans catalogue.
    [ -s "$LOCAL/catalogue.json" ] || { echo "Pas de catalogue.json dans $LOCAL : rien n'est publié."; exit 1; }
    ssh "$SERVEUR" "sudo mkdir -p $DOSSIER && sudo chown ubuntu:ubuntu $DOSSIER && rm -rf $DOSSIER/oeuvres.new && mkdir $DOSSIER/oeuvres.new"
    tar -cf - -C "$LOCAL" . | ssh "$SERVEUR" "tar -xf - -C $DOSSIER/oeuvres.new"
    # Bascule d'un coup, puis redémarrage de nginx : le volume Docker suit le dossier monté au démarrage,
    # pas son nom, il faut donc le remonter pour qu'il voie le nouveau dossier.
    ssh "$SERVEUR" "set -e
      test -s $DOSSIER/oeuvres.new/catalogue.json
      chmod -R a+rX $DOSSIER/oeuvres.new
      rm -rf $DOSSIER/oeuvres.old
      if [ -d $DOSSIER/oeuvres ]; then mv $DOSSIER/oeuvres $DOSSIER/oeuvres.old; fi
      mv $DOSSIER/oeuvres.new $DOSSIER/oeuvres
      if sudo docker ps -q -f name=^briauthe-$ENV\$ | grep -q .; then
        sudo docker restart briauthe-$ENV >/dev/null
        sudo docker exec briauthe-$ENV nginx -t
      fi"
    echo "Oeuvres publiées en $ENV"
    ;;

  *) echo "Usage : sh deploy/oeuvres.sh recuperer|publier preprod|prod <dossier>"; exit 1 ;;
esac
