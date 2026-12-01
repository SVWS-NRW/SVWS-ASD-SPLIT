# ADR 0004: Integration mit dem SVWS-Server über REST API

## Status

Accepted (übernommen aus SVWS-Prognos, um Schema-Verwaltung ergänzt)

## Kontext

ASD-Split liest Daten aus der gemeinsamen Datenbank und schreibt sie in neu angelegte
Statistik-Datenbanken auf demselben SVWS-Server (ADR 0003).

Referenz SVWS-Server: https://github.com/SVWS-NRW/SVWS-Server

## Entscheidung

* Kommunikation ausschließlich über die REST API des SVWS-Servers, Basic Auth (ADR 0010)
* Direkte Kommunikation von Browser / Electron zum Server (kein eigener Proxy im Betrieb)
* CORS im Electron-Modus über Header-Korrektur im Main Process (ADR 0014)

### Zwei API-Bereiche

| Bereich | Pfad | Zweck | Anmeldung |
|---|---|---|---|
| Schema-API | `/db/{schema}/…` | Lesen aus der gemeinsamen Datenbank, Schreiben in die Statistik-Datenbanken | SVWS-Benutzer des jeweiligen Schemas |
| Privilegierte API | `/api/schema/…` | Statistik-Datenbanken anlegen (`create/{schema}/init/{schulnummer}`), ggf. löschen | Datenbank-Benutzer mit Rechten zum Anlegen von Schemata |

### Bereits genutzte Endpunkte

* `GET /db/{schema}/schule/stammdaten` – Verbindungstest beim Anmelden, Schulnummer, Schulform,
  Schuljahresabschnitte

Weitere Endpunkte werden mit den jeweiligen Fach-ADRs ergänzt und in `docs/adr/memory.md` gelistet.

### Schnittstellen-Snapshots

`data/openAPI/server.json` (Schema-API) und `data/openAPI/allinone.json` (Kataloge) sind
eingecheckt, damit Änderungen am Server per `git diff` sichtbar werden. Die privilegierte API ist
unter `/openapi/privileged.json` beschrieben (nur mit Anmeldung abrufbar) und wird ergänzt, sobald
sie genutzt wird.

## Begründung

* SVWS stellt eine vollständige REST-Schnittstelle bereit, inkl. Schema-Verwaltung
* Der Server prüft beim Schreiben Fachlogik und Kataloge – ein direkter DB-Zugriff würde das umgehen
* Gleicher Ansatz wie in den Schwester-Apps

## Alternativen

* Direkter Datenbankzugriff → nicht unterstützt, umgeht Server-Validierung
* SchILD-NRW 3 / Datenbank-Werkzeuge manuell → fehleranfällig, nicht wiederholbar

## Konsequenzen

* Fehlerhandling für 4xx/5xx beider Bereiche erforderlich (ADR 0008)
* Lange Läufe (viele Schüler) brauchen Fortschrittsanzeige und begrenzte Parallelität
