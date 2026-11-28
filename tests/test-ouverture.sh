#!/bin/sh
# Vérifie le verrou d'ouverture de deploy/nginx.prod.conf dans un vrai conteneur nginx local.
# Usage (depuis la racine du dépôt, Docker lancé) : sh tests/test-ouverture.sh
#
# Deux conteneurs, avec la même image que le serveur (voir docker-compose.prod.yml) :
#   1. la configuration de prod telle quelle : l'heure réelle du conteneur décide ;
#   2. une copie où la date du verrou est lue dans l'en-tête X-Heure-Test au lieu de l'horloge,
#      pour essayer une date passée et une date future sans toucher à l'horloge.
# Le site servi est factice : la vraie page d'attente (site/public/attente) et un faux « vrai site ».
set -eu
cd "$(dirname "$0")/.."

IMAGE=nginx:1.29-alpine
PORT_REEL=18081
PORT_DATE=18082
TMP=$(mktemp -d)
# Sous Windows (Git Bash), docker veut un chemin Windows et ne doit pas voir ses chemins convertis.

HOTE=$(cygpath -m "$TMP" 2>/dev/null || echo "$TMP")
ECHECS=0
CONTENEURS=""

nettoyer() {
  for c in $CONTENEURS; do docker rm -f "$c" >/dev/null 2>&1 || true; done
  rm -rf "$TMP"
}
trap nettoyer EXIT

# --- Site factice -----------------------------------------------------------
mkdir -p "$TMP/site/assets" "$TMP/oeuvres/salle"
cp -r site/public/attente "$TMP/site/attente"
echo '<!doctype html><title>Briauthé</title><p>VRAI-SITE-BRIAUTHE</p>' > "$TMP/site/index.html"
printf 'faux-jpeg' > "$TMP/site/assets/test.jpg"
printf 'faux-glb' > "$TMP/site/assets/salle.glb"
echo 'abc123' > "$TMP/site/version.txt"
echo '{"salles":[]}' > "$TMP/oeuvres/catalogue.json"
printf 'faux-webp' > "$TMP/oeuvres/salle/oeuvre.webp"

cp deploy/nginx.prod.conf "$TMP/nginx.reel.conf"
sed 's/^map \$time_iso8601 \$galerie_ouverte {/map $http_x_heure_test $galerie_ouverte {/' \
  deploy/nginx.prod.conf > "$TMP/nginx.date.conf"
grep -q 'map $http_x_heure_test $galerie_ouverte' "$TMP/nginx.date.conf" || { echo "Le map du verrou est introuvable."; exit 1; }

# --- Conteneurs (docker cp plutôt que des volumes : marche aussi sous Windows) ----
demarrer() { # nom port fichier_conf (dans le dossier temporaire)
  docker create --name "$1" -p "127.0.0.1:$2:80" "$IMAGE" >/dev/null
  CONTENEURS="$CONTENEURS $1"
  MSYS_NO_PATHCONV=1 docker cp "$HOTE/site/." "$1:/usr/share/nginx/html/" >/dev/null
  MSYS_NO_PATHCONV=1 docker cp "$HOTE/oeuvres" "$1:/srv/oeuvres" >/dev/null
  MSYS_NO_PATHCONV=1 docker cp "$HOTE/$3" "$1:/etc/nginx/conf.d/default.conf" >/dev/null
  docker start "$1" >/dev/null
  MSYS_NO_PATHCONV=1 docker exec "$1" nginx -t >/dev/null 2>&1 || { docker exec "$1" nginx -t; exit 1; }
}
docker pull -q "$IMAGE" >/dev/null
demarrer briauthe-test-reel "$PORT_REEL" nginx.reel.conf
demarrer briauthe-test-date "$PORT_DATE" nginx.date.conf
for p in $PORT_REEL $PORT_DATE; do
  for _ in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null "http://127.0.0.1:$p/" && break; sleep 0.5; done
done

# --- Vérifications ----------------------------------------------------------
# verifier "libellé" port chemin heure attendu
#   attendu : attente | site | fichier:<texte> ; heure vide = pas d'en-tête X-Heure-Test
verifier() {
  libelle=$1 port=$2 chemin=$3 heure=$4 attendu=$5
  if [ -n "$heure" ]; then
    curl -s -D "$TMP/entetes" -o "$TMP/corps" -H "X-Heure-Test: $heure" "http://127.0.0.1:$port$chemin"
  else
    curl -s -D "$TMP/entetes" -o "$TMP/corps" "http://127.0.0.1:$port$chemin"
  fi
  code=$(head -n 1 "$TMP/entetes" | tr -d '\r' | cut -d' ' -f2)
  ok=1
  [ "$code" = "200" ] || ok=0
  grep -qi '^location:' "$TMP/entetes" && ok=0
  case "$attendu" in
    attente)
      grep -q 'La galerie ouvre ses portes' "$TMP/corps" || ok=0
      grep -qi '^cache-control: no-store' "$TMP/entetes" || ok=0
      grep -qi '^x-robots-tag: noindex' "$TMP/entetes" || ok=0 ;;
    site)
      grep -q 'VRAI-SITE-BRIAUTHE' "$TMP/corps" || ok=0
      grep -qi '^x-robots-tag' "$TMP/entetes" && ok=0
      grep -qi '^cache-control: no-store' "$TMP/entetes" && ok=0 ;;
    fichier:*)
      grep -q "${attendu#fichier:}" "$TMP/corps" || ok=0 ;;
  esac
  if [ $ok = 1 ]; then
    echo "  OK      $libelle"
  else
    echo "  ÉCHEC   $libelle (code $code)"
    ECHECS=$((ECHECS + 1))
  fi
}

echo "Heure réelle du conteneur : $(docker exec briauthe-test-reel date -u +%Y-%m-%dT%H:%M:%SZ)"
echo
echo "1. Configuration de prod telle quelle (heure réelle, avant le 25 décembre 2026)"
if [ "$(docker exec briauthe-test-reel date -u +%Y%m%d%H)" -lt 2026122423 ]; then
  verifier "/ renvoie la page d'attente"                       $PORT_REEL /                         "" attente
  verifier "/nimporte-quoi renvoie la page d'attente"          $PORT_REEL /nimporte-quoi            "" attente
  verifier "/assets/test.jpg renvoie la page d'attente"        $PORT_REEL /assets/test.jpg          "" attente
  verifier "/assets/salle.glb renvoie la page d'attente"       $PORT_REEL /assets/salle.glb         "" attente
  verifier "/oeuvres/catalogue.json renvoie la page d'attente" $PORT_REEL /oeuvres/catalogue.json   "" attente
  verifier "/oeuvres/salle/oeuvre.webp renvoie la page d'attente" $PORT_REEL /oeuvres/salle/oeuvre.webp "" attente
  verifier "/index.html renvoie la page d'attente"             $PORT_REEL /index.html               "" attente
  verifier "/attente/fond-galerie.webp reste accessible"       $PORT_REEL /attente/fond-galerie.webp "" fichier:WEBP
  verifier "/version.txt reste lisible par le kanban"          $PORT_REEL /version.txt              "" fichier:abc123
else
  echo "  (date réelle déjà passée : partie sautée, voir la partie 2)"
fi

echo
echo "2. Date d'ouverture factice (en-tête X-Heure-Test à la place de l'horloge)"
AVANT="2026-12-24T22:59:59+00:00"   # 23 h 59 à Paris le 24 : encore fermé
PILE="2026-12-24T23:00:00+00:00"    # minuit à Paris le 25 : ouvert
FUTUR="2026-11-28T10:00:00+00:00"
verifier "date future ($FUTUR) : / renvoie la page d'attente"          $PORT_DATE / "$FUTUR" attente
verifier "une seconde avant ($AVANT) : / renvoie la page d'attente"   $PORT_DATE / "$AVANT" attente
verifier "une seconde avant : /assets/test.jpg renvoie la page d'attente" $PORT_DATE /assets/test.jpg "$AVANT" attente
verifier "une seconde avant : /attente/fond-galerie.webp accessible" $PORT_DATE /attente/fond-galerie.webp "$AVANT" fichier:WEBP
verifier "pile à l'ouverture ($PILE) : / renvoie le vrai site"         $PORT_DATE / "$PILE" site
for date in 2026-12-25T08:00:00+00:00 2026-12-31T23:59:59+00:00 2027-01-01T00:00:00+00:00 2031-06-15T12:00:00+00:00; do
  verifier "date passée ($date) : / renvoie le vrai site" $PORT_DATE / "$date" site
done
verifier "après ouverture : /assets/test.jpg renvoie le fichier"   $PORT_DATE /assets/test.jpg "$PILE" fichier:faux-jpeg
verifier "après ouverture : /oeuvres/catalogue.json renvoie le JSON" $PORT_DATE /oeuvres/catalogue.json "$PILE" fichier:salles

echo
if [ $ECHECS -eq 0 ]; then
  echo "Tout est bon."
else
  echo "$ECHECS vérification(s) en échec."
  exit 1
fi
