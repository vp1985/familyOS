#!/bin/sh
# Alle 5 Minuten: an Termine und Geburtstage erinnern und Trainings aus VeraVital holen. Alle 15 Minuten: vergessene Zeitmessungen beenden und fällige Kalender abgleichen.
trap 'exit 0' TERM INT
run=0
while true; do
  npx tsx scripts/send-event-reminders.ts || echo "Erinnerungen: fehlgeschlagen, nächster Versuch in 5 Minuten."
  npx tsx scripts/sync-trainings.ts || echo "Trainings: fehlgeschlagen, nächster Versuch in 5 Minuten."
  if [ $((run % 3)) -eq 0 ]; then
    npx tsx scripts/close-overdue-timers.ts || echo "Zeitmessungen: fehlgeschlagen, nächster Versuch in 15 Minuten."
    npx tsx scripts/sync-calendar-sources.ts || echo "Kalender: fehlgeschlagen, nächster Versuch in 15 Minuten."
  fi
  run=$((run + 1))
  sleep 300 &
  wait $!
done
