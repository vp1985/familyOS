# TimeMark → FamilyOS

Stand: aktiv unter **Arbeitskonto → Aus TimeMark übernehmen**. Code: `lib/timemark-format.ts` (lesen, prüfen) und `lib/timemark-import.ts` (speichern).

## Daten

FamilyOS liest das Format, das TimeMark unter `/api/time-tools/sessions` ohnehin ausgibt. Auch eine einzelne Sitzung oder die ganze Datei mit `timerSessions` geht. Genutzt werden nur:

```ts
{
  id: string;           // Schlüssel gegen doppelten Import
  name: string;
  state: { kind: "STOPWATCH" | "COUNTDOWN" | "INTERVAL"; status: "COMPLETED"; elapsedMs: number }; // ohne Pausen
  createdAt: string;    // Beginn
  updatedAt: string;    // letzte Aktion
}
```

Läuft ein Countdown von selbst ab, bleibt `updatedAt` stehen. Das Ende ist deshalb das Spätere aus `updatedAt` und Beginn plus Dauer.

## Regeln

- Nur Eltern importieren. Sie wählen je Sitzung eine Aufgabe, daraus ergibt sich die Person. TimeMark kennt keine einzelnen Nutzer, daher gibt es keine Verknüpfung.
- Jede Sitzung wird pro Familie höchstens einmal übernommen, auch bei gleichzeitigen Versuchen. Ein Import gelingt ganz oder gar nicht.
- Übersprungen werden laufende und abgebrochene Sitzungen, Schachuhren sowie Zeiten unter 1 Sekunde oder über 24 Stunden.
- TimeMark erzeugt nie Geld, eine laufende Zeit, eine Freigabe oder eine Auszahlung. Bezahlte Zeit wartet auf die Freigabe.
- FamilyOS greift nicht auf TimeMark zu und speichert keine Zugangsdaten.

Ändert TimeMark dieses Format, muss `sessionSchema` in `lib/timemark-format.ts` mitziehen.
