# Vertrag: TimeMark → FamilyOS, Version 1

Stand: vorbereitet und getestet, aber abgeschaltet (`TIME_MARK_IMPORT_ENABLED = false` in `lib/timemark-import.ts`).

## Daten

```ts
type TimeMarkCompletedSessionV1 = {
  schemaVersion: 1;
  sessionId: string;            // Schlüssel gegen doppelten Import
  ownerExternalUserId: string;  // Nutzer in TimeMark
  kind: "STOPWATCH" | "COUNTDOWN" | "INTERVAL" | "CHESS";
  status: "COMPLETED" | "CANCELLED"; // FamilyOS nimmt nur COMPLETED an
  startedAt: string;            // ISO 8601 mit Zeitzone
  endedAt: string;
  workedDurationMs: number;     // ohne Pausen, höchstens endedAt − startedAt
  label?: string;
  timeline: unknown[];
};
```

## Ablauf

1. Eltern verknüpfen ein Familienprofil mit einem TimeMark-Nutzer. Dafür braucht es die Zustimmung in TimeMark.
2. Die Sitzung kommt von Hand oder als signierter Export. FamilyOS fragt TimeMark nicht selbst ab und speichert keine Zugangsdaten.
3. Ein Elternteil sieht Bezeichnung, Zeitraum und Dauer und wählt die passende Aufgabe des verknüpften Profils.
4. Es entsteht eine Aufgabenzeit mit Quelle `TIME_MARK_IMPORT`, die auf Freigabe wartet.

Dieselbe `sessionId` wird pro Verknüpfung nur einmal übernommen; ein zweiter Import liefert die vorhandene Zeit.

## Fehlercodes

| Code | Bedeutung |
|---|---|
| `timemark-invalid` | Form, Status, Zeitraum oder Dauer passen nicht |
| `timemark-owner` | keine Verknüpfung für diesen TimeMark-Nutzer |
| `invalid-task` | keine Aufgabe gewählt oder sie gehört einer anderen Person |
| `time-forbidden` | nur Eltern dürfen importieren |

## Feste Regel

TimeMark darf in FamilyOS nie Geld, eine laufende Zeit, eine Freigabe oder eine Auszahlung erzeugen. Mitgelieferte Beträge werden verworfen.

## Was in TimeMark noch fehlt

Anmeldung bzw. Zustimmung zur Verknüpfung und ein Export in diesem Format.
