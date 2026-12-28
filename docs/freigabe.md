# Schnittstellen zu Family Access

## FamilyOS schaltet frei

FamilyOS prüft Aufgaben, Limits und Uhrzeiten, Family Access schaltet und sperrt pünktlich wieder. Verbunden wird über `.env` neben `compose.nas.yml`, danach neu starten:

```bash
FAMILYOS_UNLOCK_URL=https://freigabe.example.test
FAMILYOS_UNLOCK_TOKEN=<20 bis 200 Zeichen: Buchstaben, Ziffern, _ und ->
```

Danach die Module unter **Einstellungen → Module** einschalten, sie sind anfangs aus.

Eine Adresse bei Family Access, `/api/familyos`, nur über HTTPS und mit `Authorization: Bearer <Schlüssel>`:

| Anfrage | Antwort |
|---|---|
| `GET` | `{"durations":[30,60],"dailyMinutes":240,"services":[{"id","name","kind":"phone" oder "service"}],"devices":[{"id","name","owner","services":["<id>"],"account","ownerId"}],"accounts":[…],"locks":{…},"lockPending":["<Gerät>"]}` |
| `POST {"key","services":["<id>"],"device","minutes","apps"}` | `{"status":"confirmed","endsAt"}`, `{"status":"failed"}` oder `{"status":"unknown"}` |

- `failed` und `4xx` heißen: sicher nichts geschaltet. FamilyOS gibt die Minuten zurück. Alles andere ohne klare Antwort gilt als `unknown`.
- FamilyOS sendet jeden `key` genau einmal und wartet bis zu 150 Sekunden. Family Access darf denselben `key` nie zweimal ausführen.
- Läuft auf dem Gerät schon etwas davon, kommt die Zeit dazu. `endsAt` ist UTC und nennt das Ende, bis zu dem alles Bestellte frei ist.
- Die Kategorien der Eltern kennt nur FamilyOS. Es schickt die Dienste, die dazugehören. `phone` steht immer allein.
- `dailyMinutes` ist die Obergrenze von Family Access je Gerät und Dienst.
- Family Access prüft eigene Obergrenzen und beendet Freischaltungen selbst, auch wenn FamilyOS ausfällt.

App-Limits gehören dazu, sobald `accounts` nicht leer ist:

- Ein Konto: `{"id","name","synced","limits":{"<Paket>":Minuten},"apps":[{"id":"<Paket>","name","today","week"}]}`. `today` und `week` sind genutzte Minuten. `synced: false` heißt: Family Link zeigt die gewünschten Limits noch nicht.
- `account` am Gerät nennt das Konto, dem es gehört, sonst `null`. Nur dann darf eine Freischaltung `apps` mitschicken, die Pakete der Kategorie. Ihr Limit ist bis `endsAt` Grundzeit plus alle heute freigeschalteten Minuten, danach wieder die Grundzeit.
- `POST /api/familyos/apps` mit `{"limits":{"<Konto>":{"<Paket>":0}}}` ersetzt alle Grundzeiten. Was fehlt, bekommt sein früheres Limit zurück. FamilyOS sendet das, sobald `limits` beim Öffnen von „Freischalten“ durch Eltern abweicht, und beim Ausschalten von Family Link leer. Wiederholen ist erlaubt.

Sperren gehören dazu, sobald es `locks` gibt:

- `POST /api/familyos/locks` mit `{"locks":{"<Ziel>":["<Dienst>"]}}` ersetzt alle Sperren. Ein Ziel ist ein Gerät oder die `ownerId` eines Kindes, dann gilt es für alle seine Geräte, auch spätere. `ownerId` ist bei gemeinsamen Geräten `null`. Unbekannte Ziele lehnt Family Access mit `400` ab.
- Eine Freischaltung öffnet die Sperre bis `endsAt`. `locks` im `GET` ist der gespeicherte Stand, `lockPending` nennt Geräte, auf denen er noch nicht gilt.
- FamilyOS sendet wie bei den App-Limits: bei Abweichung, und leer beim Ausschalten von DNS.

Zum Entwickeln gibt es eine nachgebaute Gegenstelle: `npx tsx tests/fake-family-access.ts`.

## Der Freigabe-Assistent fragt Aufgaben ab

Eine Adresse, `/api/freigabe`, nur über HTTPS. Jede Anfrage braucht `Authorization: Bearer <Schlüssel>` aus **Einstellungen → Freigabe-Assistent**. `child` ist die dort angezeigte Kennung des Kindes.

| Anfrage | Wirkung | Antwort |
|---|---|---|
| `GET ?child=…` | keine | Pflichtaufgaben bis heute Abend, die das Freischalten noch sperren, auch überfällige und gemeldete, die Eltern erst bestätigen müssen |
| `POST {"type":"done","child","tasks":[…]}` | hakt genau diese Aufgaben ab, Bestätigung bleibt bei den Eltern | wie `GET`: was noch offen ist |
| `POST {"type":"unlock","child","key","services","devices","startsAt","endsAt","tasksChecked"}` | vermerkt eine Freischaltung und benachrichtigt die Eltern | `{"recorded":true}` |

Aufgaben: `{"tasks":[{"id","title","steps":[…],"overdue":null oder "seit Mo., 01.06.","waiting","needsConfirmation"}]}`

- Freischalten darf der Assistent nur, wenn `tasks` leer ist. Diese Prüfung liegt bei ihm.
- `key` ist pro Freischaltung eindeutig. Dieselbe Meldung darf wiederholt werden, vermerkt und gemeldet wird sie einmal.
- `startsAt` und `endsAt` sind UTC (`2026-06-01T13:05:00Z`). Nachmelden geht bis zu 48 Stunden.
- `tasksChecked: false` heißt: FamilyOS war nicht erreichbar, die Aufgaben wurden nicht abgefragt.
- Fehler: `401` Schlüssel ungültig, `400` Anfrage ungültig, `404` Kind unbekannt.
