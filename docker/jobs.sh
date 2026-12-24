#!/bin/sh
# Alle 15 Minuten: vergessene Zeitmessungen beenden und fällige Kalender abgleichen.
trap 'exit 0' TERM INT
while true; do
  npx tsx scripts/close-overdue-timers.ts || echo "Zeitmessungen: fehlgeschlagen, nächster Versuch in 15 Minuten."
  npx tsx scripts/sync-calendar-sources.ts || echo "Kalender: fehlgeschlagen, nächster Versuch in 15 Minuten."
  sleep 900 &
  wait $!
done
