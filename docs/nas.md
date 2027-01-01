# FamilyOS auf dem NAS mit Tailscale

FamilyOS läuft in Docker auf dem NAS und ist nur über dein Tailscale-Netz erreichbar, zu Hause und unterwegs unter derselben Adresse. Ein offener Port am Router ist nicht nötig.

## Voraussetzungen

- Docker mit Compose und Git auf dem NAS, dazu Zugang per SSH. Je nach Einrichtung brauchen die `docker`-Befehle `sudo`.
- Zugriff auf die fertigen Images, siehe unten.
- Tailscale auf dem NAS und auf jedem Handy oder PC, der FamilyOS öffnen soll.
- In der [Tailscale-Verwaltung](https://login.tailscale.com/admin/dns) unter **DNS**: MagicDNS und HTTPS-Zertifikate eingeschaltet. Der Name des NAS steht danach in öffentlichen Zertifikatslisten, erreichbar ist es dadurch nicht.

## Zugriff auf die Images

GitHub baut nach jeder geprüften Änderung zwei Images (`familyos-app` und `familyos-tools`, für Intel/AMD und ARM). Neue Pakete sind dort zunächst privat. Einer von zwei Wegen:

- **Öffentlich machen (einfacher):** auf GitHub unter **Packages** beide Pakete öffnen → **Package settings** → **Change visibility** → **Public**. Sie enthalten nur den ohnehin öffentlichen Code, keine Familiendaten und keine Passwörter.
- **Privat lassen:** auf GitHub ein klassisches Zugriffstoken nur mit dem Recht `read:packages` anlegen und auf dem NAS einmal anmelden. Das Token bei der Passwortfrage einfügen. Läuft es ab, bleiben Updates aus.

```bash
sudo docker login ghcr.io -u DEIN-GITHUB-NAME
```

## Einrichten

Auf dem NAS, im Ordner für deine Docker-Projekte:

```bash
git clone https://github.com/vp1985/familyOS.git && cd familyOS
```

Datenbank-Passwort einmalig erzeugen. Es bleibt in `.env` auf dem NAS:

```bash
test -e .env || (umask 077; echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env)
```

Laden und starten:

```bash
sudo sh docker/update.sh
```

Verschlüsselte Adresse im Tailscale-Netz freigeben:

```bash
tailscale serve --bg 3000
```

Der Befehl zeigt die Adresse an, z. B. `https://nas.dein-netz.ts.net`. Dort unter `/register` die Familie anlegen.

- **Tailscale läuft selbst in Docker:** `docker exec <container> tailscale serve --bg 3000`. Der Container braucht dafür `network_mode: host`.
- **Port 3000 ist belegt:** `FAMILYOS_PORT=3080` in `.env` ergänzen, neu starten und `tailscale serve --bg 3080` verwenden.
- **`http://192.168…` geht absichtlich nicht:** Die Anmeldung braucht HTTPS. Nutze auch zu Hause die Tailscale-Adresse.

### Reverse Proxy statt Tailscale-Adresse

Wer schon einen Reverse Proxy mit eigener Domain und Zertifikaten betreibt, z. B. den Nginx Proxy Manager, trägt FamilyOS dort ein und lässt `tailscale serve` weg:

- **Ziel:** `http`, Adresse des Geräts mit FamilyOS und dessen `FAMILYOS_PORT`. Zertifikat und „Force SSL“ einschalten, Zugriff auf das Heimnetz beschränken.
- **Proxy auf einem anderen Gerät:** `FAMILYOS_BIND=0.0.0.0` in `.env` ergänzen und übernehmen:

```bash
sudo docker compose -f compose.nas.yml up -d --no-build
```

Der Port ist dann im ganzen Heimnetz offen, anmelden kann man sich trotzdem nur über die HTTPS-Adresse. Am Router keinen Port dafür freigeben. Unterwegs geht es weiter über Tailscale, wenn es das Heimnetz mit einschließt.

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

Von Hand, jederzeit:

```bash
sudo sh docker/update.sh
```

Das Skript lädt die neue Version, sichert die Datenbank, stellt sie um und schaltet erst dann um. Schlägt vorher etwas fehl, läuft die bisherige Version weiter.

Automatisch jede Stunde, einmalig im Ordner `familyOS` einrichten. Ohne neue Version passiert nichts. Wer nur nachts aktualisieren will, ersetzt `7 *` am Anfang durch `30 4`.

```bash
echo "7 * * * * root cd '$PWD' && sh docker/update.sh >> update.log 2>&1" | sudo tee /etc/cron.d/familyos
```

Ob es geklappt hat, steht in `update.log`. Direkt nach einem Merge kann dort einmal „lässt sich nicht laden“ stehen, weil GitHub noch baut. Der nächste Lauf holt es nach. Nach einem Systemupdate des NAS kann der Eintrag fehlen, dann den Befehl wiederholen. Abschalten:

```bash
sudo rm /etc/cron.d/familyos
```

Automatische Updates bedeuten: Was in `main` landet, läuft kurz darauf mit vollen Rechten auf dem NAS. Schütze dein GitHub-Konto deshalb mit Zwei-Faktor-Anmeldung.

Ohne GitHub-Images geht es auch: `docker compose -f compose.nas.yml up -d --build` baut auf dem NAS, solange `FAMILYOS_VERSION` nicht in `.env` steht.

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

Der Dienst `jobs` verschickt Erinnerungen an Termine und Geburtstage, gleicht verbundene Kalender ab und beendet vergessene Zeitmessungen. Ein eigener Cron ist nicht nötig.
