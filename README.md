# FamilyOS

Familien-Cockpit für Alltag, Kinder, Geld und Organisation. Läuft am PC im breiten Layout mit Seitenleiste (ab 1024 px) und am Handy mit unterer Leiste.

Technik: Next.js (App Router, Server Actions), React, TypeScript, Tailwind CSS, Prisma und PostgreSQL.

## Funktionen

| Gruppe | Bereiche |
|---|---|
| Alltag | Start, Kalender (mit wiederkehrenden Terminen, Feiertagen je Bundesland, Schulferien für Niedersachsen, Geburtstagen und iCal-Feeds), Aufgaben mit Serien (auf Wunsch mit Ferienpause) und Belohnungen, Listen, Essensplan mit Rezepten (auch für Thermomix und Airfryer), gemeinsame Einkaufsliste |
| Kinder | Kinder-Modus, Stundenplan, Medienzeit, Regeln, Folgen, Punkte, Belohnungen und Badges |
| Geld | Kinderkonten, Arbeitskonto, Haushaltsbudget, Projekte mit geteilten Ausgaben |
| Gemeinsames Gerät | Familientafel unter `/tafel`: heutige Schule, Termine und Aufgaben je Person, Essen, Einkaufsliste |
| Organisation | Planung, Beziehungen (alle Menschen außerhalb der Familie, einmal angelegt), Renovierung (abschaltbar), Tools, Familie, Einstellungen |

## Rollen

| | Eltern | Betreuung | Kind |
|---|---|---|---|
| Kalender, Essensplan, Rezepte, Regeln, Tools | verwalten | lesen | lesen |
| Aufgaben | verwalten, bestätigen | sehen, abhaken | nur eigene, abhaken |
| Stundenplan | verwalten | lesen | nur eigenen |
| Listen | verwalten | abhaken | eigene, im Kinder-Modus |
| Einkaufsliste | alles, Einkauf abschließen und buchen | eintragen, abhaken | eintragen, abhaken |
| Mitteilungen | Termine, auf Wunsch Geburtstage, wenn ein Kind wartet oder sich Zeit freischaltet | keine | eigene und gemeinsame Termine, Antworten der Eltern |
| Punkte und Badges | vergeben | nein | Rangliste und Badges aller Kinder |
| Geld, Medienzeit, Folgen | alle | nein | nur eigene |
| Aufgabenzeit und Arbeitskonto | messen, freigeben, auszahlen | nein | eigene messen, Auszahlung beantragen |
| Budget, Projekte, Planung, Beziehungen, Renovierung, Einstellungen | ja | nein | nein |

- Wer die Familie anlegt, verwaltet auch die Zugänge weiterer Eltern. Weitere Eltern verwalten Betreuungs- und Kinderzugänge.
- Hakt die Betreuung eine Aufgabe mit Geldbonus ab, müssen die Eltern sie noch bestätigen.
- Die Familientafel läuft auf einem Tablet oder Fernseher, das Eltern dort unter „Einstellungen“ freigeben. Das Gerät ist nicht angemeldet und zeigt nur die Tafel. Abhaken dort zählt wie bei der Betreuung.
- Die Liste der sichtbaren Bereiche steht in `lib/family-access-policy.ts`. Jede Datenfunktion prüft die Rolle zusätzlich selbst.

## Bearbeiten

Eltern ändern Einträge über „Bearbeiten“ im selben Formular wie beim Anlegen. Dabei gilt:

- **Aufgaben:** Offene Termine übernehmen die Änderung, erledigte bleiben. Neue Termine entstehen nur, wenn sich Zeitplan oder Personen ändern. Sobald Zeit erfasst ist, steht der Lohn des Termins fest.
- **Monatliche Beträge:** Änderungen gelten ab dem laufenden Monat, wenn er noch offen ist, sonst ab dem nächsten.
- **Listenvorlagen:** Schon gestartete Listen behalten ihre Punkte.
- **Kinderkonten:** Name und Buchungsrecht lassen sich ändern. Löschen geht nur bei leeren, unbenutzten Konten.
- **Projekte:** Wer Ausgaben oder Abrechnungen hat, bleibt beteiligt.
- **Buchungen auf Kinder- und Arbeitskonten:** Sie werden storniert oder korrigiert, nie überschrieben.

## Freischalten

Kinder schalten sich unter „Freischalten“ selbst Handyzeit, Spiele oder andere Dienste frei. Ohne Regel ist nichts erlaubt.

Eingeschaltet wird das unter **Einstellungen → Module**, getrennt für Family Link (Handyzeit und App-Limits) und DNS (Internetdienste). Das geht nur in einer Familie je Server. Was aus oder nicht mit Family Access verbunden ist, erscheint nirgends. Kategorien und Regeln bleiben beim Ausschalten erhalten, eine laufende Freischaltung endet normal. Ohne Family Link bekommen die Apps ihre früheren Limits zurück.

- **Kategorien** legen Eltern selbst an, z. B. „Social Media“ oder „Filme und Serien“, und ordnen ihnen Dienste zu.
- **Je Kind und Kategorie:** Geräte, Minuten pro Tag, die Auswahl beim ersten Mal am Tag, die Auswahl zum Verlängern und wie oft es geht. Dazu je Kind die erlaubte Uhrzeit.
- **Je Gerät:** eine Obergrenze für alle Kinder zusammen, z. B. für den Fernseher. Die Minuten zählen für das Kind, das freischaltet.
- **Apps am Handy:** Zu einer Kategorie gehören auch Apps, z. B. Instagram. Ihr Tageslimit in Family Link steht auf der Grundzeit, normalerweise 0, steigt beim Freischalten um die Minuten und fällt danach zurück. Das wirkt auch unterwegs. Es gilt für Kinder mit zugeordnetem Family-Link-Konto, einer Regel für die Kategorie und einem eigenen Gerät darin. Freischalten auf dem Fernseher öffnet die App am Handy nicht.
- **Statistik:** freigeschaltete Minuten heute und in den letzten 7 Tagen, dazu die am Handy genutzten Minuten der zugeordneten Apps.
- Aufgaben mit „Vor dem Freischalten nötig“ kommen zuerst. Meldet das Kind sie als erledigt, sind sie abgehakt und warten auf die Eltern. Mit „Freischalten erst nach Bestätigung“ reicht die Meldung nicht.
- Eltern schalten ohne Limit, Uhrzeit und Aufgaben frei. Das zählt nicht zum Limit des Kindes.
- Ist ein Ergebnis unklar, zählen die Minuten mit, und das Kind kann dasselbe bis zum geplanten Ende nicht erneut anfordern.
- Geschaltet wird in Family Access (`family-access`). Einrichten: [docs/freigabe.md](docs/freigabe.md).
- Jede Freischaltung steht auf der Startseite und kommt als eine Mitteilung, zusammen mit den gemeldeten Aufgaben.
- „Stimmt nicht“ öffnet die Aufgabe wieder. Eine laufende Freischaltung endet dadurch nicht, die nächste ist aber gesperrt.
- Der ältere Freigabe-Assistent mit PIN fragt dieselben Aufgaben ab. Er wird unter **Einstellungen → Freigabe-Assistent** verbunden, sobald ein Modul zum Freischalten aktiv ist.

## Aufgabenzeit und Lohn

- Eine Aufgabe hat entweder keinen Lohn, einen Festbetrag oder einen Stundenlohn. Der Lohn wird beim Start der Messung festgeschrieben und gilt nur für Kinder.
- Der Server misst die Zeit; pro Person läuft höchstens eine Messung. Vergessene Messungen enden um Mitternacht. Das passiert beim nächsten Öffnen der App oder per Cron mit `npm run timers:close`.
- Bezahlte Zeit wird erst nach der Freigabe durch Eltern gutgeschrieben. Der Festbetrag gilt einmal pro Aufgabe, auch bei mehreren Etappen.
- Buchungen auf dem Arbeitskonto werden nie geändert. Eine spätere Korrektur bucht den Unterschied, der Saldo kann dadurch negativ werden.
- Ein Auszahlungsantrag reserviert das Guthaben. Bar geht nur in Schritten von 10 €, Überweisungen auf den Cent. Bankdaten werden nicht gespeichert.
- Probeläufe der Eltern liefern Schritte und Dauer für neue Aufgaben und werden nicht bezahlt.

### Zeiten aus TimeMark

Unter **Arbeitskonto → Aus TimeMark übernehmen** laden Eltern abgeschlossene Sitzungen als JSON hoch und ordnen sie Aufgaben zu. Die Datei liefert TimeMark selbst unter `/api/time-tools/sessions?status=COMPLETED`. Jede Sitzung wird pro Familie nur einmal übernommen, Geld entsteht dabei nie. Eine falsch zugeordnete Zeit lehnst du ab und trägst sie bei der richtigen Aufgabe nach. Regeln: [Vertrag](.hermes/plans/references/timemark-familyos-import-contract-v1.md).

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

## Auf dem NAS und als Handy-App

`compose.nas.yml` startet FamilyOS samt Datenbank, Migrationen, nächtlicher Datensicherung und wiederkehrenden Aufgaben in Docker. Über eine HTTPS-Adresse, z. B. von Tailscale, lässt es sich auf dem Handy wie eine App installieren und verschickt Mitteilungen. Ohne Verbindung erscheint ein Hinweis, Daten werden auf dem Handy nicht gespeichert. Schritt für Schritt: [Anleitung](docs/nas.md).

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

## Trainings aus VeraVital

Zeigt, wer diese Woche trainiert hat, dazu einen Trainingskalender mit Übungen, Sätzen und Gewichten, und meldet Aufgaben wie „Sport machen“ als erledigt. Einrichten und Schnittstelle: [docs/veravital.md](docs/veravital.md)

## Kalender abgleichen

Verbundene iCal-Feeds lassen sich in der App von Hand abgleichen oder regelmäßig per Cron:

```bash
npm run calendar:sync
```

Derselbe Befehl verlängert auch wiederkehrende Termine ohne Enddatum. Sie sind immer gut zwei Jahre im Voraus eingetragen.
