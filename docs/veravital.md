# Trainings aus VeraVital

FamilyOS holt alle fünf Minuten ab, wer wann wie lange trainiert hat. Gewicht, Übungen, Körperdaten und Ernährung bleiben in VeraVital.

## Verbinden

1. Adresse in `.env` neben `compose.nas.yml` eintragen und neu starten:

   ```bash
   VERAVITAL_URL=https://veravital.example.test
   ```

2. In VeraVital unter **Einstellungen → Familie → Mit FamilyOS verbinden** einen Schlüssel erzeugen.
3. In FamilyOS unter **Einstellungen → Training aus VeraVital** einfügen und die Personen zuordnen.
4. Bei Aufgaben wie „Sport machen“ den Haken „Training in VeraVital erledigt die Aufgabe“ setzen.

Ein Training ab zehn Minuten erledigt höchstens eine Aufgabe derselben Person vom selben Tag. Trainings von vor gestern zählen nicht, damit das Verbinden keine alten Aufgaben abhakt. Bestätigen und Geld bleiben bei den Eltern. Lehnen sie ab, wird die Aufgabe durch dasselbe Training nicht noch einmal gemeldet.

## Schnittstelle, Version 1

`GET /api/familyos/workouts?since=<ISO-Zeitpunkt>` mit `Authorization: Bearer vv_…`, nur über HTTPS:

```json
{
  "version": 1,
  "members": [{ "id": "…", "name": "Mika" }],
  "workouts": [{ "id": "…", "memberId": "…", "name": "Ganzkörper", "startedAt": "2026-12-31T15:00:00.000Z", "endedAt": "2026-12-31T15:32:00.000Z", "durationSec": 1920 }]
}
```

- Ein Schlüssel gilt für eine Familie. `401` heißt: Er ist ungültig oder getrennt.
- `workouts` enthält nur abgeschlossene Trainings mit mindestens einem Satz und ist für den Zeitraum vollständig. Was fehlt, löscht FamilyOS bei sich.
- `since` bezieht sich auf `endedAt`, ist UTC mit `Z` und reicht höchstens 31 Tage zurück. FamilyOS fragt die letzten 14 Tage ab.
- `durationSec` zählt bis zum letzten Satz und ohne lange Unterbrechungen, ist also oft kürzer als `endedAt` minus `startedAt`.
- Wer aus der Familie entfernt und neu hinzugefügt wird, bekommt eine neue `memberId` und muss neu zugeordnet werden.
