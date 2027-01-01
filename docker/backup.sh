#!/bin/sh
# Datensicherung für das NAS-Paket. Aufrufe: loop (Dienst), now, restore <Datei>. Anleitung: docs/nas.md
set -eu
umask 077
DIR=/backups
KEEP_DAILY=14
KEEP_MONTHLY=12
KEEP_EXTRA=10

record_status() {
  psql -qX -v ON_ERROR_STOP=1 -v size="$1" >/dev/null 2>&1 <<'SQL' || echo "Hinweis: Zeitpunkt der Sicherung konnte nicht in FamilyOS vermerkt werden."
INSERT INTO "BackupStatus" ("id", "finishedAt", "sizeBytes") VALUES (1, now() AT TIME ZONE 'utc', :size)
ON CONFLICT ("id") DO UPDATE SET "finishedAt" = excluded."finishedAt", "sizeBytes" = excluded."sizeBytes";
SQL
}

# Erst unter vorläufigem Namen schreiben und prüfen: Eine .dump-Datei ist damit immer vollständig.
create_backup() {
  target="/backups/${1:?}"
  if ! pg_dump --format=custom --file="$target.part" || ! pg_restore --list "$target.part" >/dev/null; then
    rm -f "/backups/${1:?}.part"
    echo "Sicherung fehlgeschlagen." >&2
    return 1
  fi
  chown "$(stat -c %u:%g "$DIR")" "$target.part" 2>/dev/null || true
  mv "$target.part" "$target"
  record_status "$(stat -c %s "$target")"
  echo "Gesichert: $1"
}

daily_files() { ls "$DIR" | grep -E '^familyos-[0-9]{4}-[0-9]{2}-[0-9]{2}\.dump$' | sort || true; }
extra_files() { ls "$DIR" | grep -E '^familyos-[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9]{6}-[a-z-]+\.dump$' | sort || true; }

# Behält die letzten Tage und je Monat die erste Sicherung. Fremde Dateien bleiben unberührt.
prune() {
  keep="$(daily_files | tail -n "$KEEP_DAILY"; daily_files | awk '{ month = substr($0, 10, 7); if (month != last) print; last = month }' | tail -n "$KEEP_MONTHLY"; extra_files | tail -n "$KEEP_EXTRA")"
  { daily_files; extra_files; } | while read -r file; do
    echo "$keep" | grep -qxF "$file" || rm -f "/backups/${file:?}"
  done
}

extra_backup() { create_backup "familyos-$(date +%Y-%m-%d-%H%M%S)-$1.dump"; }

case "${1:-}" in
  loop)
    trap 'exit 0' TERM INT
    until [ "$(psql -qXAt -c "SELECT to_regclass('\"BackupStatus\"') IS NOT NULL" 2>/dev/null)" = t ]; do sleep 2 & wait $!; done
    while true; do
      today="familyos-$(date +%Y-%m-%d).dump"
      pause=900
      # Ab 3 Uhr, nach einer Pause des NAS sofort. Die allererste Sicherung entsteht direkt beim Start.
      if [ ! -e "$DIR/$today" ] && { [ "$(date +%H)" -ge 3 ] || [ -z "$(daily_files)" ]; }; then
        if create_backup "$today"; then prune; else
          # Beim ersten Start kann die Migration noch laufen und die Sicherung stören.
          [ -n "$(daily_files)" ] || pause=10
          echo "Nächster Versuch in $pause Sekunden." >&2
        fi
      fi
      sleep "$pause" &
      wait $!
    done
    ;;
  now)
    extra_backup manuell
    prune
    ;;
  restore)
    file="$DIR/$(basename "${2:-.}")"
    if [ ! -f "$file" ]; then
      echo "Aufruf: restore <Datei>. Vorhanden sind:" >&2
      ls "$DIR" | grep '\.dump$' >&2 || echo "(keine)" >&2
      exit 1
    fi
    pg_restore --list "$file" >/dev/null
    extra_backup vor-wiederherstellung
    # Erst vollständig in eine neue Datenbank einspielen, dann tauschen. Schlägt etwas fehl, bleibt der alte Stand.
    fresh="${PGDATABASE}_neu"
    dropdb --if-exists --maintenance-db=postgres "$fresh"
    createdb --maintenance-db=postgres "$fresh"
    if ! pg_restore --exit-on-error --no-owner --dbname="$fresh" "$file"; then
      dropdb --if-exists --maintenance-db=postgres "$fresh"
      echo "Wiederherstellung fehlgeschlagen. Der bisherige Stand ist unverändert." >&2
      exit 1
    fi
    dropdb --force --maintenance-db=postgres "$PGDATABASE"
    psql -qX -v ON_ERROR_STOP=1 -d postgres -c "ALTER DATABASE \"$fresh\" RENAME TO \"$PGDATABASE\""
    record_status "$(stat -c %s "$file")"
    echo "Wiederhergestellt: $(basename "$file"). Jetzt FamilyOS wieder starten."
    ;;
  *)
    echo "Aufruf: loop | now | restore <Datei>" >&2
    exit 1
    ;;
esac
