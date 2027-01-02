# FamilyOS: Entscheidungen und Arbeitsregeln

Für jede neue Sitzung. Funktionen, Rollen und Befehle stehen im [README](README.md), hier nur, was dort nicht steht. Bei neuen Entscheidungen mitpflegen und kurz halten. Das Repo ist öffentlich: keine persönlichen Angaben eintragen.

## Rahmen

- **Auf dem Server installiert, aber noch im Aufbau** (Stand 31.12.2026). Bis alles vollständig läuft, dürfen Daten verloren gehen. Die zusätzliche Sicherung auf das NAS kommt erst danach, bis dahin nicht vorschlagen und nichts davon abhängig machen. Schemaänderungen trotzdem immer als Migration, die auch mit vorhandenen Daten läuft. Ändert sich das, zuerst diese Zeile anpassen.
- **Antworten:** Deutsch, direkt, ohne Wiederholungen. Erst planen, dann bauen. Kritik und eigene Vorschläge sind erwünscht.
- **Tempo:** Jede fertige Aufgabe endet mit einer klaren Empfehlung, was als Nächstes drankommt und warum.
- **Ein Chat pro Projekt.** Absprachen zwischen FamilyOS, VeraVital und TimeMark laufen über den FamilyOS-Chat.

## Entscheidungen

- **PC und Handy:** Ab 1024 px volle Breite mit Seitenleiste, darunter Handy-Ansicht. Keine feste Mindestbreite.
- **Betreuung** (Rolle `viewer`): sieht den Alltag und darf abhaken. Kein Geld, keine Zeiten, keine Einstellungen.
- **Kinder:** sehen von Geschwistern nur Punkte und Badges, sonst nur Eigenes und Gemeinsames.
- **Symbole von Personen:** ein Emoji oder eine selbst gezeichnete Figur (`lib/avatars.ts`), weil Emojis Frisur, Haar- und Hautfarbe nicht frei kombinieren. Beides steht in `FamilyMember.icon`. Anzeigen nur über `MemberIcon`, `MemberName` oder, wo nur Text geht, `iconText`.
- **Geld:** Buchungen werden storniert oder korrigiert, nie überschrieben. Lohn entsteht erst durch die Freigabe der Eltern.
- **Einkaufsliste:** Alle tragen ein und haken ab. Fremde Einträge ändern, Einkauf abschließen und buchen nur Eltern.
- **Betrieb:** Docker auf dem eigenen NAS, erreichbar nur im Heimnetz und über Tailscale, mit HTTPS über Tailscale oder einen Reverse Proxy ([Anleitung](docs/nas.md)). GitHub baut nach grüner CI aus `main` fertige Images, das NAS holt sie mit `docker/update.sh` (stündlich per Cron oder von Hand). Kein Watchtower: Sicherung und Migration müssen vor dem Umschalten laufen. **Jeder Merge kann also innerhalb rund einer Stunde live gehen, auch tagsüber.** Die Datenbank wird nachts gesichert (`docker/backup.sh`), Warnung in der App nach zwei Tagen ohne Sicherung.
- **Passwort vergessen:** kein öffentliches Rücksetzen und kein E-Mail-Versand. Eltern setzen es unter „Familie“ zurück, für das Hauptkonto gibt es einen Befehl auf dem Server.
- **Handy:** installierbare Web-App. Der Service Worker speichert nur die Offline-Seite, nie Familiendaten.
- **Mitteilungen:** nur, wenn jemand auf jemanden wartet oder ein Termin oder Geburtstag ansteht (`lib/event-reminders.ts`, `lib/birthday-reminders.ts`), nie mit Beträgen oder Begründungen. Das Gerät hängt an der Anmeldung und endet mit ihr. Betreuung bekommt keine. Neue Ereignisse kommen in `lib/push-events.ts`.
- **Wiederkehrende Termine:** Jeder Termin ist ein eigener Eintrag (`lib/calendar-series.ts`), damit andere Bereiche nichts von Serien wissen müssen. Nachgetragen wird nur nach vorn, so bleiben ausgelassene Termine weg. Einzeln geänderte lösen sich aus der Serie.
- **Personen ausblenden** im Kalender gilt je Gerät (Cookie) und nur für Termine. Feiertage, Ferien und Geburtstage bleiben stehen.
- **Feiertage:** werden je Bundesland berechnet (`lib/holidays.ts`), nicht als Termine gespeichert. So gibt es keine Doppelten, und niemand löscht sie. Schulferien legt das Land fest: Sie stehen für Niedersachsen bis Sommer 2030 in `lib/school-holidays.ts` und müssen danach ergänzt werden.
- **Jeder Mensch nur einmal** (`lib/people.ts`): Familienmitglieder als `FamilyMember`, alle anderen als `RelationshipContact`. Elternzugänge hängen über `FamilyUser.familyMemberId` an ihrem Profil (`lib/parent-profiles.ts`), umbenannt wird nur mit `renameMember`. Rechte kommen weiter allein aus der Rolle. Neue Bereiche wählen von dort (`PersonPicker`, `saveToPerson`) und legen keine eigene Namensliste an. Vorlieben und Geschenke eines Mitglieds hängen an einem Kontakt mit `familyMemberId`, der bei Bedarf entsteht. Wer beschenkt wird, sieht Geschenklisten und Geschenkideen für sich selbst nicht, auch keinen Hinweis darauf: Abfragen dazu laufen immer über `lib/gift-privacy.ts`. Kinder und Betreuung sehen von Kontakten nur Name und Geburtstag oder den Namen in der Schachuhr.
- **Geburtstage:** werden wie Feiertage je Tag berechnet (`lib/birthdays.ts`), nicht als Termine gespeichert. Für Familienmitglieder zählt das Profil, für alle anderen der Kontakt. Sehen dürfen sie alle, eintragen nur Eltern. Erinnert werden nur Eltern, weil es ums Geschenk geht, und nur, wenn sie es selbst einschalten.
- **Ferienpause:** Serien mit Haken lassen Feiertage und Schulferien beim Erzeugen aus, es gibt dort also keine Aufgabe. Ein ausgelassener Termin löst den vorigen ab wie ein echter. Das Bundesland nur über `changeHolidayState` ändern, sonst stimmen die schon eingetragenen Termine nicht.
- **Stundenplan:** eine feste Woche je Kind (`SchoolDay`), ohne A/B-Wochen und Vertretungen. Anzeige nur über `getSchoolOn` oder `getNextSchool`, die lassen Feiertage und Ferien aus.
- **Essensplan und Kalender bleiben getrennt.** Der Essensplan zeigt Termine nur als Info, der Kalender zeigt kein Essen. Hat die kochende Person um die Essenszeit einen Termin, warnt der Essensplan (`lib/meal-conflicts.ts`), umgeplant wird von Hand. Wer kocht, entscheidet die Familie spontan, darum keine festen Kochtage.
- **Rezepte** (`Dish`) legen nur Eltern an, lesen dürfen alle. Jedes hat bis zu drei Zubereitungen: normal, Thermomix, Airfryer. Kategorien sind eine feste Liste (`lib/dish-categories.ts`). Umgerechnet werden nur die Zutaten, darum stehen in den Schritten keine Mengen. Küchengeräte lassen sich je Familie ausschalten (`Family.disabledDevices`), ihre Anleitungen bleiben gespeichert. Der Import per Link (`lib/recipe-import.ts`) liest nur schema.org-Angaben, füllt das Formular aus und speichert nie selbst. Im öffentlichen Repo liegen keine fremden Rezepte. Nährwerte gehören nach VeraVital. Der Essensplan übernimmt die Werte und hängt danach nicht mehr daran. Gleiche Namen gibt es je Familie nur einmal (`dishKey`). Bewertet wird mit drei Smileys je Person: Kinder nur für sich, Eltern auch für andere, Betreuung gar nicht. Sehen dürfen die Bewertungen alle, weil sie beim Planen helfen.
- **Familientafel** (`/tafel`): eigener Schlüssel je Gerät (`BoardDevice`) statt Anmeldung, immer mit den Rechten der Betreuung. Alle in der Wohnung sehen dort die Aufgaben aller, darum kein Geld, keine Punkte, Folgen, Notizen und Planungsaufgaben. Neue Inhalte daran messen. Abruf über eigene Adressen statt Server Actions, weil die Seite Updates übersteht.
- **Freischalten** (seit Dezember 2026): FamilyOS ist die Oberfläche für Kinder und Eltern und entscheidet über Aufgaben, Limits und Uhrzeiten. Family Access (Repo `family-access`) schaltet DNS und Family Link im Hintergrund und sperrt selbst wieder. Minuten werden gebucht, bevor etwas gesendet wird, und nur nach einem sicheren Fehlschlag zurückgegeben. Nie automatisch wiederholen: Bonuszeit addiert sich. Pro Freischaltung gibt es genau eine Mitteilung. Kategorien gehören FamilyOS, Family Access kennt nur Dienste und Geräte. Gebucht wird pro Familie nacheinander, weil sich Kinder Geräte teilen. DNS und Family Link sind einzeln abschaltbar (`lib/unlock-modules.ts`); sichtbar ist nur, was eingeschaltet und verbunden ist. Die Verbindung gehört einer Familie, weil sich im Heimnetz jeder als neue Familie registrieren kann. App-Limits sind Sollwerte: FamilyOS schickt nur die Grundzeiten (`lib/unlock-apps.ts`), Family Access gleicht laufend ab und führt die Nutzung.
- **Freigabe-Assistent mit PIN:** bleibt als Reserve. Eigener Schlüssel statt Anmeldung (`UnlockBridge`), Adresse `/api/freigabe`. Er darf nur Pflichtaufgaben abhaken, nie bestätigen.
- **TimeMark:** Import nur von Hand durch Eltern, ohne Zugriff auf TimeMark und ohne Verknüpfung von Nutzern. [Regeln](.hermes/plans/references/timemark-familyos-import-contract-v1.md)
- **Trainings aus VeraVital** ([Schnittstelle](docs/veravital.md)): Gespeichert werden nur Name, Zeitpunkt und Dauer, der Schlüssel gehört einer Familie. Der Trainingskalender (`/app/training`) holt Übungen, Sätze und Gewichte bei jedem Öffnen frisch und speichert sie nicht. Eltern sehen alle, Kinder nur sich, Betreuung und Familientafel nichts. Keine Bewertung, kein Vergleich zwischen Personen. Änderungen am Format in beiden Projekten abstimmen. Ein Training meldet Aufgaben nur, es bestätigt nie.
- **Fitness und gemeinsames Training** gehören in VeraVital, nicht hierher.
- **Prisma bleibt auf 6:** Version 7.10 hatte im Dezember 2026 selbst hohe Sicherheitsmeldungen. Die `overrides` in `package.json` beheben die Lücken der CLI und können weg, sobald Prisma nachzieht.

## Arbeitsweise

- Pro Thema ein Branch und ein PR. Gemergt wird nach grünen Tests, Lint, Typprüfung, Build und CI.
- Rechte gehören immer in die Datenfunktion, nicht nur in die Oberfläche. Neue Aktionen mit Eltern, Betreuung, Kind und fremder Familie prüfen, auch direkt am Server.
- Neue Oberflächen bei 360 px und 1440 px ansehen.
- Nach neuen oder gelöschten Seiten: `rm -rf .next && npx next typegen`, sonst meldet `tsc` alte Typen.

## Offen

- **WebUntis und IServ** (Plan steht, vom Nutzer auf später verschoben): nur über iCal-Links, nie mit gespeicherten Schul-Passwörtern.
  - IServ: Die Link-Freigabe eines Kalenders passt schon heute in „Kalender verbinden“. Klausurkalender und Aufgaben sind darin voraussichtlich nicht enthalten. Links mit `webcal://` lehnt das Formular noch ab.
  - WebUntis: eigener Link je Kind im Stundenplan statt im Kalender, sonst wird jede Stunde ein Termin. Stündlich laden, daraus die Woche sowie Beginn und Ende zeigen. „Mitnehmen“ bleibt von Hand, ohne Link gilt `SchoolDay`.
  - Vorher klären: Hat die Schule den iCal-Link für Eltern oder Schüler freigeschaltet ([Zusatzmodul nötig](https://help.untis.at/hc/de/articles/360014979580))? Wie stehen Ausfall und Vertretung im Link? Das zeigt erst ein echter Plan.
- **Eigene schulfreie Tage** (Idee, zurückgestellt): bewegliche Ferientage und Studientage von Hand eintragen. Sie müssen in `isHolidayBreak` einfließen, damit Stundenplan und Ferienpause sie beachten, und schon eingetragene Aufgaben wie in `changeHolidayState` abgleichen.
- **Essensplan, nächste Stufen** (Ideen): wer mitisst, danach Kochen und Tischdecken als Aufgaben.
- Hintergrundbilder für Grundrisse: brauchen einen Datei-Upload. Erst bauen, wenn die Renovierung wirklich genutzt wird.
- Mahlzeiten aus VeraVital im Essensplan: VeraVital braucht dafür zuerst eine abgesicherte Schnittstelle.
- Die Skizze `sketches/025-familyos-veravital-board` hängt an derselben Schnittstelle.
- `.hermes/plans/2026-08-08_…` ist umgesetzt und nur noch Historie. Beim TimeMark-Import gilt der Vertrag oben, nicht der Plan.
