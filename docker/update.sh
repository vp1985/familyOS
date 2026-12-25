#!/bin/sh
# Installiert oder aktualisiert FamilyOS auf dem NAS mit den fertigen Images von GitHub. Anleitung: docs/nas.md
# Reihenfolge: laden, sichern, Datenbank umstellen, erst dann umschalten. Bis dahin läuft die alte Version weiter.
set -eu
cd "$(dirname "$0")/.."

fail() { echo "$(date '+%F %T') FEHLER: $1" >&2; exit 1; }
compose() { docker compose -f compose.nas.yml "$@"; }

# Git als Eigentümer des Ordners, sonst gehören Dateien danach root und Git verweigert den Dienst.
as_owner() {
  owner="$(stat -c %U .)"
  if [ "$(id -u)" -eq 0 ] && [ "$owner" != root ]; then sudo -H -u "$owner" "$@"; else "$@"; fi
}

# Als Funktion, damit die Shell das Skript ganz gelesen hat, bevor Git es austauscht.
main() {
  exec 9>.update.lock
  flock -n 9 || fail "Es läuft schon eine Aktualisierung."
  grep -q '^POSTGRES_PASSWORD=.' .env 2>/dev/null || fail "In .env fehlt POSTGRES_PASSWORD."

  as_owner git fetch -q origin main || fail "GitHub ist nicht erreichbar."
  new="$(as_owner git rev-parse FETCH_HEAD)"
  old="$(sed -n 's/^FAMILYOS_VERSION=//p' .env)"
  [ "$new" != "$old" ] || { echo "$(date '+%F %T') Aktuell: $new"; return 0; }

  image="$(sed -n 's/^FAMILYOS_IMAGE=//p' .env)"
  image="${image:-ghcr.io/vp1985/familyos}"
  for part in tools app; do
    docker pull -q "$image-$part:$new" >/dev/null || fail "$image-$part:$new lässt sich nicht laden. Entweder baut GitHub noch (rund 10 Minuten nach dem Merge) oder die Anmeldung bei ghcr.io fehlt."
  done

  running="$(compose ps -q postgres)"
  if [ -n "$running" ]; then compose run --rm backup now || fail "Ohne Sicherung keine Aktualisierung."; fi

  as_owner git merge -q --ff-only "$new" || fail "Im Ordner wurden Dateien geändert. „git status“ zeigt, welche."
  FAMILYOS_VERSION="$new" compose run --rm migrate || fail "Die Datenbank ließ sich nicht umstellen. Die bisherige Version läuft weiter."

  (umask 077; : > .update.env)
  if [ -n "$old" ]; then sed "s/^FAMILYOS_VERSION=.*/FAMILYOS_VERSION=$new/" .env > .update.env
  else { cat .env; echo "FAMILYOS_VERSION=$new"; } > .update.env; fi
  # Inhalt ersetzen statt Datei, damit Eigentümer und Rechte bleiben.
  cat .update.env > .env
  rm -f .update.env
  compose up -d --no-build --wait --wait-timeout 180 || fail "FamilyOS startet nicht richtig. „docker compose -f compose.nas.yml logs --tail 50“ zeigt den Grund."
  # Das Sicherungsskript liegt im Ordner, nicht im Image. Erst ein Neustart nimmt die neue Fassung.
  if [ -n "$running" ]; then compose restart backup; fi
  if [ -n "$old" ]; then docker image rm "$image-app:$old" "$image-tools:$old" >/dev/null 2>&1 || true; fi
  echo "$(date '+%F %T') Aktualisiert auf $new"
}

main; exit
