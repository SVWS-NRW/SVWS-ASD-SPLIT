# SVWS ASD-Split — Projekt-Memory für neue Sessions

> Ersetzt nicht die ADRs, sondern bietet einen schnellen Einstieg.
> Nach jeder größeren Änderung aktualisieren.

## Was ist dieses Projekt?

Vue-3-SPA (+ Electron) für Schulen mit **mehreren Schulnummern** (meist zwei, selten drei – immer
als Liste modellieren, nie als festes Paar). Im Alltag liegen alle Schüler in einer **gemeinsamen
SVWS-Datenbank**; für die amtliche Statistik legt ASD-Split je Schulnummer ein **frisches Schema**
an und überträgt per SVWS-REST-API die statistikrelevanten Daten, die Lehrkräfte und eine
Unterrichtsverteilung. Zuordnung über **Schülervermerke**: je Schulnummer eine Vermerkart mit der Schulnummer als
Bezeichnung (ADR 0015, *nicht* `externeSchulNr`).
Die gemeinsame DB läuft danach normal weiter. Fachkonzept und offene Fragen: ADR 0003.

Technik, Aussehen und Konventionen sind 1:1 von **SVWS-Prognos** übernommen
(`../SVWS-Prognos`, dort `docs/adr/memory.md`).

## Sicherheits-Constraints (absolut einzuhalten)

| Regel | Details |
|---|---|
| Credentials nur im RAM | Passwort nur im Closure von `apiClient.ts`; kein localStorage/sessionStorage |
| Credentials nie loggen | Weder Konsole noch Fehlermeldungen |
| Gemeinsame Datenbank nur lesen | ASD-Split schreibt nicht ins Quellschema (ADR 0003) |
| Commits | Der Nutzer committet selbst – nicht committen |

## Stand

| Bereich | Stand |
|---|---|
| Anmeldung gemeinsame DB | ✅ `ConnectView` → `authStore.connect()` → `GET /schule/stammdaten` |
| Dashboard | ✅ Info-Kachel (Schulnummer, Schule, Schema …); Kacheln „Stammschul-Zuordnung“ und „Statistik-Datenbanken erzeugen“ gesperrt („in Planung“) |
| Stammschul-Zuordnung | ⏳ Vermerkarten mit 6-stelliger Bezeichnung = Schulnummern (ADR 0015) |
| Abschnitte | aktueller (1. Hj.) + letzter vor den Sommerferien (ADR 0016) |
| Zielschemata | Name = Schulnummer, SQLite-Sicherung vor Neuanlage (ADR 0017) |
| Lehrkräfte / Unterricht | Vorgabe der Anwender, Schüleranzahl je Schulnummer als Hilfe (ADR 0018) |
| Statistik-Datenbanken | ⏳ privilegierte Anmeldung, `/api/schema/create/{schema}/init/{schulnummer}` |

## Testdatenbank

| | |
|---|---|
| Schema | `asdsplit` auf `localhost:8443` (Server 1.6.0-SNAPSHOT, Verbindung aus `.env`) |
| Gemeinsame Schulnummer | 198420 (PS, PRIMUS-Schule), Jahrgänge 01–10, Klassen a–c |
| Stammschulen | 184883 und 190860 (Vorbild: Laborschule Bielefeld), Vermerkarten-ID 10 und 11 |
| Abschnitte | 2025/2 (ID 2, Vorabschnitt) und 2026/1 (ID 1, aktuell) |
| 2026/1 | 825 Schüler (750 aktiv, 75 Neuaufnahme), 180 Lehrkräfte – SVWS-MockFactory `--full-setup` |
| 2025/2 | Klassen 10a–c, 80 Schüler mit Status 8 (Abschluss) – `scripts/testdaten-abschluss.mjs` |

Stammschul-Vermerke kommen aus `scripts/testdaten-stammschule.mjs` bzw. `testdaten-abschluss.mjs`.
Verteilung je Jahrgang: Klasse a → 184883, Klasse b → gemischt, Klasse c → 190860. Fehlerfälle:
ohne Vermerk sind die IDs 138, 275 und 412, mehrdeutig sind 549 und 686. Noch nicht vorhanden: Entlassdaten und
Abschlüsse der Abschlussschüler, Abgänger (Status 9) und eine Unterrichtsverteilung.

**Stolperfalle:** `GET /schueler/abschnitt/{id}/auswahlliste` liefert für einen früheren Abschnitt
auch alle Schüler, die dort gar keinen Lernabschnitt haben (2025/2: 905 Einträge statt 80). Die
Schüler eines Abschnitts deshalb über Lernabschnitt bzw. Klasse des Abschnitts bestimmen.

## Genutzte Endpunkte

| Endpunkt | Wo |
|---|---|
| `GET /db/{schema}/schule/stammdaten` | `svwsService.loadSchulstammdaten()` |
| `GET /schule/vermerkarten`, `GET /schueler/vermerke/vermerkart/{id}` | Testdaten-Skripte, später Zuordnung |
| `POST /schule/schuljahresabschnitte/vor-erstem` (ab Server 1.6) | `scripts/testdaten-abschluss.mjs` |

## Befehle

```bash
npm run dev          # Vite Dev-Server mit SVWS-Proxy
npx vitest run       # Tests
npm run build        # vue-tsc + Bundle nach dist/
npm run electron:dev # Electron mit gebautem Bundle
```
