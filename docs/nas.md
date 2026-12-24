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

## Aktualisieren

```bash
git pull && docker compose -f compose.nas.yml up -d --build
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

`down` behält die Daten. Mit `down -v` wird auch die Datenbank gelöscht.

Der Dienst `jobs` gleicht verbundene Kalender ab und beendet vergessene Zeitmessungen. Ein eigener Cron ist nicht nötig.

Eine automatische Datensicherung ist noch nicht enthalten. Richte sie ein, bevor ihr euch auf die Daten verlasst.
