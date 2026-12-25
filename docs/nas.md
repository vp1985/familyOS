# FamilyOS auf dem NAS mit Tailscale

FamilyOS läuft in Docker auf dem NAS und ist nur über dein Tailscale-Netz erreichbar, zu Hause und unterwegs unter derselben Adresse. Ein offener Port am Router ist nicht nötig.

## Voraussetzungen

- Docker mit Compose auf dem NAS und Zugang per SSH. Je nach Einrichtung brauchen die `docker`-Befehle `sudo`.
- Tailscale auf dem NAS und auf jedem Handy oder PC, der FamilyOS öffnen soll.
- In der [Tailscale-Verwaltung](https://login.tailscale.com/admin/dns) unter **DNS**: MagicDNS und HTTPS-Zertifikate eingeschaltet. Der Name des NAS steht danach in öffentlichen Zertifikatslisten, erreichbar ist es dadurch nicht.

## Einrichten

Auf dem NAS, im Ordner für deine Docker-Projekte:

```bash
git clone https://github.com/vp1985/familyOS.git && cd familyOS
```

Datenbank-Passwort einmalig erzeugen. Es bleibt in `.env` auf dem NAS:

```bash
test -e .env || (umask 077; echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env)
```

Bauen und starten. Der erste Bau dauert einige Minuten:

```bash
docker compose -f compose.nas.yml up -d --build
```

Verschlüsselte Adresse im Tailscale-Netz freigeben:

```bash
tailscale serve --bg 3000
```

Der Befehl zeigt die Adresse an, z. B. `https://nas.dein-netz.ts.net`. Dort unter `/register` die Familie anlegen.

- **Tailscale läuft selbst in Docker:** `docker exec <container> tailscale serve --bg 3000`. Der Container braucht dafür `network_mode: host`.
- **Port 3000 ist belegt:** `FAMILYOS_PORT=3080` in `.env` ergänzen, neu starten und `tailscale serve --bg 3080` verwenden.
- **`http://192.168…` geht absichtlich nicht:** Die Anmeldung braucht HTTPS. Nutze auch zu Hause die Tailscale-Adresse.

## Aufs Handy bringen

Tailscale auf dem Handy einschalten, die Adresse öffnen und dann:

- **Android (Chrome):** Menü → **Zum Startbildschirm hinzufügen** → **Installieren**. Langes Drücken auf das Symbol öffnet Einkaufsliste oder Kalender direkt.
- **iPhone (Safari):** Teilen → **Zum Home-Bildschirm**. Danach in der App einmal neu anmelden.

Erscheint „FamilyOS ist nicht erreichbar“, ist meist Tailscale auf dem Handy aus. Am PC bieten Chrome und Edge die Installation in der Adressleiste an.

## Datensicherung

Der Dienst `backup` sichert die Datenbank beim ersten Start und danach jede Nacht ab 3 Uhr in den Ordner `backups`. War das NAS nachts aus, holt er es nach. Er behält die letzten 14 Tage und die erste Sicherung jedes Monats für ein Jahr. Eltern sehen den letzten Stand unter **Einstellungen**. Nach zwei Tagen ohne Sicherung erscheint eine Warnung auf der Startseite.

- **Anderer Ordner:** `FAMILYOS_BACKUP_DIR=/pfad/zum/ordner` in `.env` ergänzen und FamilyOS neu starten.
- **Zweite Kopie:** Liegt die Sicherung nur auf dem NAS, hilft sie nicht, wenn das NAS selbst ausfällt. Lass den Ordner zusätzlich auf ein anderes Gerät kopieren, z. B. mit dem Sicherungsprogramm des NAS.
- **Vertraulich:** Die Dateien enthalten alle Familiendaten und sind nicht verschlüsselt.

Jetzt von Hand sichern:

```bash
docker compose -f compose.nas.yml run --rm backup now
```

### Wiederherstellen

Das ersetzt alle aktuellen Daten durch den Stand der Datei. Der bisherige Stand wird vorher automatisch als `…-vor-wiederherstellung.dump` gesichert.

Vorhandene Sicherungen zeigen:

```bash
docker compose -f compose.nas.yml run --rm backup restore
```

FamilyOS anhalten:

```bash
docker compose -f compose.nas.yml stop app jobs
```

Einspielen, mit dem Namen der gewünschten Datei:

```bash
docker compose -f compose.nas.yml run --rm backup restore familyos-2026-12-27.dump
```

Wieder starten:

```bash
docker compose -f compose.nas.yml up -d
```

## Mitteilungen

Jede Person schaltet sie auf jedem Gerät selbst ein: **Mehr → Mitteilungen → Einschalten**, danach „Test senden“. Auf iPhone und iPad geht das nur in der installierten App vom Home-Bildschirm.

- Das NAS braucht dafür Internet. Zugestellt wird verschlüsselt über Google, Apple, Mozilla oder Microsoft, je nach Browser.
- Die Meldung kommt auch ohne Tailscale an. Zum Öffnen muss Tailscale unterwegs laufen.
- Kommt auf Apple-Geräten kein Test an, eine erreichbare Kontaktadresse in `.env` eintragen und neu starten: `FAMILYOS_PUSH_CONTACT=mailto:name@example.de`. Apple und Google sehen diese Adresse.

## Passwort vergessen

Kinder und Betreuung bekommen ein neues Passwort von den Eltern unter **Familie**, weitere Eltern von der Person, die die Familie angelegt hat. Hat diese Person ihr eigenes vergessen, hilft ein Befehl auf dem NAS:

```bash
docker compose -f compose.nas.yml exec jobs npx tsx scripts/reset-password.ts name@example.de
```

Er zeigt ein neues Passwort an und meldet alle Geräte dieses Zugangs ab. Ohne E-Mail zeigt er die vorhandenen Zugänge. Nach vielen Fehlversuchen kann die Anmeldung noch bis zu 15 Minuten gesperrt sein.

## Aktualisieren

Neue Version holen und vorher sichern:

```bash
git pull && docker compose -f compose.nas.yml run --rm backup now
```

```bash
docker compose -f compose.nas.yml up -d --build
```

Datenbankänderungen laufen dabei automatisch mit, die Daten bleiben erhalten.

## Nachsehen und stoppen

```bash
docker compose -f compose.nas.yml ps -a
```

```bash
docker compose -f compose.nas.yml logs --tail 50
```

```bash
docker compose -f compose.nas.yml down
```

`down` behält die Daten. Mit `down -v` wird auch die Datenbank gelöscht, die Dateien im Ordner `backups` bleiben.

Der Dienst `jobs` verschickt Terminerinnerungen, gleicht verbundene Kalender ab und beendet vergessene Zeitmessungen. Ein eigener Cron ist nicht nötig.
