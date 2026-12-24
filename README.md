# FamilyOS

Familien-Cockpit für Alltag, Kinder, Geld und Organisation. Läuft am PC im breiten Layout mit Seitenleiste (ab 1024 px) und am Handy mit unterer Leiste.

Technik: Next.js (App Router, Server Actions), React, TypeScript, Tailwind CSS, Prisma und PostgreSQL.

## Funktionen

| Gruppe | Bereiche |
|---|---|
| Alltag | Start, Kalender (mit iCal-Feeds), Aufgaben mit Serien und Belohnungen, Listen, Essensplan |
| Kinder | Kinder-Modus, Medienzeit, Regeln, Folgen, Punkte, Belohnungen und Badges |
| Geld | Kinderkonten, Haushaltsbudget, Projekte mit geteilten Ausgaben |
| Organisation | Planung, Beziehungen, Renovierung (abschaltbar), Tools, Familie, Einstellungen |

## Rollen

| | Eltern | Betreuung | Kind |
|---|---|---|---|
| Kalender, Essensplan, Regeln, Tools | verwalten | lesen | lesen |
| Aufgaben | verwalten, bestätigen | sehen, abhaken | nur eigene, abhaken |
| Listen | verwalten | abhaken | eigene, im Kinder-Modus |
| Punkte und Badges | vergeben | nein | Rangliste und Badges aller Kinder |
| Geld, Medienzeit, Folgen | alle | nein | nur eigene |
| Budget, Projekte, Planung, Beziehungen, Renovierung, Einstellungen | ja | nein | nein |

- Wer die Familie anlegt, verwaltet auch die Zugänge weiterer Eltern. Weitere Eltern verwalten Betreuungs- und Kinderzugänge.
- Hakt die Betreuung eine Aufgabe mit Geldbonus ab, müssen die Eltern sie noch bestätigen.
- Die Liste der sichtbaren Bereiche steht in `lib/family-access-policy.ts`. Jede Datenfunktion prüft die Rolle zusätzlich selbst.

## Lokaler Start

```bash
cp .env.example .env
npm install
docker compose up -d postgres
npx prisma migrate deploy
npm run dev
```

Danach <http://localhost:3000/register> öffnen. Zugänge für Kinder und Betreuung legst du unter **Familie** an.

Datenbank leeren und neu aufbauen (löscht alle Daten):

```bash
npx prisma migrate reset
```

## Prüfen

```bash
npm test
npm run lint
npm run build
```

Ist `DATABASE_URL` gesetzt, laufen auch die Datenbanktests; sie räumen ihre Testdaten selbst wieder weg. Dieselben Prüfungen laufen bei jedem Pull Request auf GitHub.

## Zeiten im Code

- Fälligkeiten, Termine und Mahlzeiten sind **Wandzeit**: Die UTC-Felder des Datums enthalten die Uhrzeit, wie sie in der Familie auf der Uhr steht.
- Erstellungszeiten, Medien-Sperren und Zeitmessung sind echte Zeitpunkte und werden in `Europe/Berlin` angezeigt.

Umrechnung und Formatierung stehen in `lib/local-time.ts`.

## Kalender abgleichen

Verbundene iCal-Feeds lassen sich in der App von Hand abgleichen oder regelmäßig per Cron:

```bash
npm run calendar:sync
```
