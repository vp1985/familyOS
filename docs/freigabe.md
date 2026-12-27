# Schnittstelle für den Freigabe-Assistenten

Eine Adresse, `/api/freigabe`, nur über HTTPS. Jede Anfrage braucht `Authorization: Bearer <Schlüssel>` aus **Einstellungen → Freigabe-Assistent**. `child` ist die dort angezeigte Kennung des Kindes.

| Anfrage | Wirkung | Antwort |
|---|---|---|
| `GET ?child=…` | keine | offene Pflichtaufgaben bis heute Abend, auch überfällige |
| `POST {"type":"done","child","tasks":[…]}` | hakt genau diese Aufgaben ab, Bestätigung bleibt bei den Eltern | wie `GET`: was noch offen ist |
| `POST {"type":"unlock","child","key","services","devices","startsAt","endsAt","tasksChecked"}` | vermerkt eine Freischaltung und benachrichtigt die Eltern | `{"recorded":true}` |

Aufgaben: `{"tasks":[{"id","title","steps":[…],"overdue":null oder "seit Mo., 01.06."}]}`

- Freischalten darf der Assistent nur, wenn `tasks` leer ist. Diese Prüfung liegt bei ihm.
- `key` ist pro Freischaltung eindeutig. Dieselbe Meldung darf wiederholt werden, vermerkt und gemeldet wird sie einmal.
- `startsAt` und `endsAt` sind UTC (`2026-06-01T13:05:00Z`). Nachmelden geht bis zu 48 Stunden.
- `tasksChecked: false` heißt: FamilyOS war nicht erreichbar, die Aufgaben wurden nicht abgefragt.
- Fehler: `401` Schlüssel ungültig, `400` Anfrage ungültig, `404` Kind unbekannt.
