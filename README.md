# SVWS ASD-Split

Werkzeug für Schulen in NRW mit **mehreren Schulnummern** (meist zwei, selten drei), die im Alltag alle Schüler in einer
gemeinsamen SVWS-Datenbank führen, die amtliche Schulstatistik aber je Schulnummer abgeben müssen.

ASD-Split liest die gemeinsame Datenbank, ordnet jeden Schüler über seine **Stammschule** einer
Schulnummer zu und überträgt die statistikrelevanten Daten, die Lehrkräfte und eine Unterrichtsverteilung über die
SVWS-API in je eine **frische Datenbank pro Schulnummer**. Diese Statistik-Datenbanken werden
einmalig für die Statistik verwendet. Die gemeinsame Datenbank wird nur gelesen und läuft danach
normal weiter (Versetzung, neues Schuljahr usw.).

```
                 Gemeinsame Datenbank
         (eine der Schulnummern oder eine andere)
                          │
      Zuordnung über die Stammschule des Schülers
                ┌─────────┼ ─ ─ ─ ─ ─ ┐
                ▼         ▼           ▼
          Statistik-DB  Statistik-DB  Statistik-DB
          Schulnr. A    Schulnr. B    Schulnr. C (selten)
```

> **Stand:** Anmeldung an der gemeinsamen Datenbank, Dashboard und Ansicht „Stammschul-Zuordnung“
> (Schüler und Lehrkräfte, ADR 0019), Einstellungen, Anlegen der Statistik-Datenbanken (ADR 0020) und Übertragung von
> Lehrkräften, Klassen, Schülern und Unterricht (ADR 0021).

## Architektur auf einen Blick

Technik, Aufbau und Aussehen entsprechen SVWS-Prognos, SVWS-Import und SVWS-Abschlussberechnungen.

| Bereich | Entscheidung | ADR |
|---|---|---|
| Frontend | Vue 3 + TypeScript SPA | [0001](docs/adr/0001-spa-vue-typescript.md) |
| Build / Deployment | Vite + Electron (AppImage, NSIS) + statisches Web-Bundle | [0002](docs/adr/0002-build-und-auslieferung.md) |
| Fachkonzept | Gemeinsame DB → je Schulnummer ein frisches Schema, Zuordnung über Schülervermerke, Übertragung per REST | [0003](docs/adr/0003-fachkonzept-schulnummern-split.md) |
| Datenzugriff | SVWS REST API (Schema-API + privilegierte Schema-Verwaltung) | [0004](docs/adr/0004-svws-integration.md) |
| Komponentenstruktur | SFC + Composition API, `views/`, `components/`, `services/` | [0005](docs/adr/0005-komponentenstruktur-vue.md) |
| State Management | Pinia | [0006](docs/adr/0006-statemanagement-pinia.md) |
| Validierung | 3-lagig: Zuordnung vollständig → Vorbedingungen → Ergebnisabgleich | [0007](docs/adr/0007-validierungsstrategie.md) |
| Fehlerhandling | Zentraler Error-Service, Toast-Notifications | [0008](docs/adr/0008-fehlerhandling-logging.md) |
| API-Layer | Axios, Service-Kapselung | [0009](docs/adr/0009-api-kommunikation.md) |
| Authentifizierung | Basic Auth, nur im Arbeitsspeicher | [0010](docs/adr/0010-authentifizierung-basic-auth.md) |
| Projektstruktur | Wie SVWS-Prognos | [0011](docs/adr/0011-projektstruktur.md) |
| Routing | Vue Router, Hash-History | [0012](docs/adr/0012-routing.md) |
| Design System | Emerald-Palette, PrimeVue 4 / Aura, CSS Custom Properties | [0013](docs/adr/0013-design-system.md) |
| Desktop | Electron, Startmenü-Ordner „SVWS“ | [0014](docs/adr/0014-electron.md) |
| Stammschule | Vermerkart je Schulnummer (Bezeichnung = Schulnummer) | [0015](docs/adr/0015-stammschule-vermerk.md) |
| Abschnitte | aktueller Abschnitt + letzter Abschnitt vor den Sommerferien | [0016](docs/adr/0016-schuljahresabschnitte.md) |
| Zielschemata | Name = Schulnummer, Sicherung vor Neuanlage | [0017](docs/adr/0017-zielschemata-archivierung.md) |
| Lehrkräfte / Unterricht | Aufteilung nach Vorgabe der Anwender | [0018](docs/adr/0018-lehrkraefte-unterricht.md) |
| Zuordnungsansicht | Reiter Schüler/Lehrkräfte, Abordnungsmatrix, Teilabordnungen | [0019](docs/adr/0019-zuordnungsansicht.md) |
| Statistik-Datenbanken | Schulnummern als globale Einstellung, Anlegen mit Root-Zugang (nicht gespeichert) | [0020](docs/adr/0020-statistik-datenbanken-anlegen.md) |
| Übertragung | Grundgerüst, Lehrkräfte, Klassen, Schüler, Unterricht; Protokoll und Abgleich | [0021](docs/adr/0021-datenuebertragung.md) |

Schnelleinstieg für neue Entwicklungssitzungen: [docs/adr/memory.md](docs/adr/memory.md).

## Entwicklung

```bash
npm install
cp .env.example .env    # optional: Anmeldeformular im Dev-Server vorbelegen (Schema-Auswahl: docs/verbindung.md)
npm run dev             # Dev-Server auf http://localhost:5173 (mit SVWS-Proxy)
npx vitest run          # Tests
npm run build           # Statisches Bundle → dist/
npm run electron:dev    # Electron-App mit gebautem Bundle
npm run release:build   # AppImage + NSIS-Installer + Web-ZIP → release/ (ohne Versionserhöhung/Upload)
npm run release         # Version erhöhen, bauen, Commit + Tag pushen, GitHub-Draft
```

### Release erstellen

Voraussetzungen: `wine` (für den Windows-Installer), angemeldete [GitHub CLI](https://cli.github.com/),
alle Änderungen committet, Branch mit Upstream auf GitHub.

```bash
npm run release          # patch: 0.1.0 → 0.1.1
npm run release minor    # minor: 0.1.0 → 0.2.0
npm run release major    # major: 0.1.0 → 1.0.0
```

Ablauf und Fehlerfälle wie in SVWS-Prognos: [scripts/release.mjs](scripts/release.mjs) prüft die
Voraussetzungen, erhöht die Version (Commit + Tag), baut, pusht und legt den Release-Entwurf an.
Schlägt der Build fehl, wird die Versionserhöhung lokal zurückgenommen.

### Testdaten

Für eine Testdatenbank (Verbindung aus `.env`, Probelauf jeweils mit `--dry-run`):

```bash
node scripts/testdaten-stammschule.mjs   # Vermerkarten + Stammschul-Vermerke (Jg. 01–04 → 190860, 05–10 → 184883)
node scripts/testdaten-abschluss.mjs     # Abschnitt 2025/2, Klassen 10a–c, 80 Abschlussschüler (Status 8)
node scripts/testdaten-unterricht.mjs    # Fächer, Klassenunterricht, jahrgangsübergreifende Kurse
node scripts/testdaten-schulkatalog.mjs  # Katalog Schulen: 190860 (LSB-G) und 184883 (LSB-GE) aus der Schuldatei
node scripts/testdaten-lehrer.mjs        # Lehrkräfte: Stammschule, Einsatzstatus, Rechtsverhältnis, Teilzeit, Pflichtstundensoll
node scripts/testdaten-lehrer-qualifikation.mjs  # Lehrämter, Lehrbefähigungen, Unterrichtsfächer
node scripts/testdaten-lehrer-kuerzel.mjs  # Statistik-Kürzel aus dem Kürzel (4 Zeichen, eindeutig)
node scripts/testdaten-herkunft.mjs      # Herkunftsschule 190860 für alle Schüler ab Jg. 05
node scripts/testdaten-klassenart.mjs     # Klassenart und Organisationsform der Schüler aus der Klasse
node scripts/testdaten-epjahre.mjs        # EP-Jahre E2 für die Jahrgänge 01 und 02
```

Die Grunddaten (Lehrkräfte, Klassen, Schüler) erzeugt SVWS-MockFactory. Details: [docs/adr/memory.md](docs/adr/memory.md).

## Betrieb

* **Desktop:** AppImage bzw. Windows-Installer aus den GitHub-Releases.
* **Web:** Inhalt der `*-webapp.zip` auf einen Webserver legen. Der SVWS-Server muss dann CORS für
  diese Herkunft erlauben.
* **Impressum:** `public/impressum.example.js` als `impressum.js` neben die `index.html` legen und
  anpassen (im Dev-Server: `impressum.md` im Projektverzeichnis).

## SVWS-Schnittstelle (OpenAPI + Kataloge)

Unter [data/openAPI/](data/openAPI/) liegen Snapshots der Schnittstelle des SVWS-Servers:

| Datei | Inhalt | Aktuelle Version abrufen |
|---|---|---|
| `server.json` | OpenAPI-Beschreibung der Schema-API (`/db/{schema}/…`) | `https://localhost:8443/openapi/server.json` |
| `allinone.json` | Alle ASD-/Core-Types-Kataloge | `https://localhost:8443/types/allinone.json` |
| `privileged.json` | Schema-Verwaltung (`/api/schema/…`), nur mit Anmeldung | `https://localhost:8443/openapi/privileged.json` |

```bash
curl -k -o data/openAPI/server.json    https://localhost:8443/openapi/server.json
curl -k -o data/openAPI/allinone.json  https://localhost:8443/types/allinone.json
curl -k -u <db-benutzer> -o data/openAPI/privileged.json https://localhost:8443/openapi/privileged.json
git diff --stat data/openAPI/
```

## Datenschutz

Zugangsdaten werden nur im Arbeitsspeicher gehalten, es gibt keinen Zwischenserver. Details:
[docs/datenschutz.md](docs/datenschutz.md) (wird auch in der App angezeigt).

## Verwandte Projekte

* [SVWS-Server](https://github.com/SVWS-NRW/SVWS-Server) — REST-API
* SVWS-Prognos, SVWS-Import, SVWS-Abschlussberechnungen — gleiche technische Basis
