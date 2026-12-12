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
| Dashboard | ✅ Kacheln: Info, Stammschul-Zuordnung, Statistik-Datenbanken erzeugen, Einstellungen |
| Stammschul-Zuordnung | ✅ `/zuordnung`, Reiter Schüler + Lehrkräfte (ADR 0019): Kacheln, Jahrgangsmatrix, Abordnungsmatrix, Stundenbalken, Hinweise. Logik in `services/zuordnung.ts` (+ Test), Daten in `stores/zuordnung.ts` |
| Abschnitte | aktueller (1. Hj.) + letzter vor den Sommerferien (ADR 0016) |
| Zielschemata | Name = Schulnummer, SQLite-Sicherung vor Neuanlage (ADR 0017) |
| Lehrkräfte / Unterricht | Vorgabe der Anwender, Schüleranzahl je Schulnummer als Hilfe (ADR 0018) |
| Statistik-Datenbanken | 🟡 Anlegen + Initialisieren + Prüfen (ADR 0020, `/statistik-datenbanken`); Root, DB-Benutzer und Admin-Kennwort werden abgefragt, nie gespeichert. Ein Durchgang: prüfen → (löschen) → anlegen → init → Admin-Kennwort → Anmeldung prüfen; vorhandene Schemata: SQLite-Sicherung und „Neu anlegen“ mit Bestätigung |
| Übertragung | ✅ ADR 0021: Grundgerüst, Lehrkräfte, Klassen, Kurse, Schüler, Unterricht (`services/uebertragung*.ts`, `unterrichtPlan.ts`, `UebertragungDialog.vue`). Test 12.12.2026: 184883 527 Schüler/125 Lehrkräfte/30 Kurse/3873 Leistungen, 190860 373/103/30/2611; Lehrerstunden 759 = 477 + 282, ohne Fehler. Lehrkräfte der Schulleitung lassen sich erst nach `DELETE /lehrer/schulleitung/multiple` löschen. Admin-Kennwort der Ziele in `.env` (`SVWS_ZIEL_ADMIN_PASSWORD`) |
| Einstellungen | ✅ `/einstellungen`: Schulnummern in globaler Client-Config (`SVWS-ASD-Split` / `schulnummern`), Stand `asdsplit`: `["184883","190860"]` |

## Testdatenbank

| | |
|---|---|
| Schema | `asdsplit` auf `localhost:8443` (Server 1.6.0-SNAPSHOT, Verbindung aus `.env`) |
| Gemeinsame Schulnummer | 198420 (PS, PRIMUS-Schule), Jahrgänge 01–10, Klassen a–c |
| Stammschulen | 190860 = Primarstufe (Jg. 01–04), 184883 = Gesamtschule ohne Oberstufe (Jg. 05–10); Vorbild Laborschule Bielefeld; Vermerkarten-ID 11 bzw. 10 |
| Abschnitte | 2025/2 (ID 2, Vorabschnitt) und 2026/1 (ID 1, aktuell) |
| Katalog Schulen | 190860 → Kürzel `LSB-G` (Schulform G, ID 213), 184883 → `LSB-GE` (Schulform GE, ID 212) – Daten aus der Schuldatei, `scripts/testdaten-schulkatalog.mjs` |
| Herkunftsschule | alle Schüler ab Jg. 05 (530, inkl. Abschlussschüler) kommen von 190860 (Katalog-ID 213), Entlassjahrgang 04, Wechsel Sek I passend zum Jahrgang, erste Schulform Sek I GE – `scripts/testdaten-herkunft.mjs` |
| 2026/1 | 825 Schüler (750 aktiv, 75 Neuaufnahme), 180 Lehrkräfte – SVWS-MockFactory `--full-setup` |
| Unterricht 2026/1 | 6525 Leistungsdaten, 42 jahrgangsübergreifende Kurse (Jg. 04+05, 01–03, 07–10) – `scripts/testdaten-unterricht.mjs` |
| Klassenart / Organisationsform | alle 825 Schüler 2026/1: 7002 (Regelklasse) / 3001001 (Halbtag), aus der Klasse übernommen – `scripts/testdaten-klassenart.mjs` |
| EP-Jahre | alle Schüler Jg. 01 und 02 (2026/1): E2 (`idEpJahre` 2) – `scripts/testdaten-epjahre.mjs` |
| Statistik-Kürzel | alle Lehrkräfte: Kürzel ohne Umlaute/Sonderzeichen auf 4 Zeichen, bei Dopplung 3 Zeichen + Ziffer ab 1 – `scripts/testdaten-lehrer-kuerzel.mjs` |
| Lehrkräfte 2026/1 | 79 Stammschule 190860, 101 Stammschule 184883 (Feld `stammschulnummer` der Personalabschnittsdaten); 33 mit Einsatzstatus A (auch an der anderen Schulnummer tätig); Teilzeit P 28 / GE 24; Pflichtstundensoll Vollzeit 28 bzw. 25,5 – `scripts/testdaten-lehrer.mjs` (ALTH, ID 92, von Hand gepflegt und ausgenommen) |
| Lehrämter 2026/1 | je Lehrkraft 1 Lehramt (04 Grundschule 51, 00 Primarstufe 12, 19 Sek I + Primarstufe 34, 17 HRGe 42, 20 Sek I 16, 27 GyGe 20, 96 ohne Staatsprüfung 5) mit 2–3 Lehrbefähigungen; 381 Unterrichtsfächer – `scripts/testdaten-lehrer-qualifikation.mjs` |
| 2025/2 | Klassen 10a–c, 80 Schüler mit Status 8 (Abschluss) – `scripts/testdaten-abschluss.mjs`; Abschlüsse MSA-Q 30, MSA 26, EESA 14, ESA 7, OA 3; Entlassdatum 17.07.2026, Entlassjahrgang 10 |

Stammschul-Vermerke kommen aus `scripts/testdaten-stammschule.mjs` (aktueller Abschnitt) und
`testdaten-abschluss.mjs` (Abschlussschüler 2025/2), gemeinsame Regel in `scripts/lib/stammschule.mjs`.
Die Skripte gleichen ab: abweichende Vermerke werden gelöscht, fehlende angelegt. Fehlerfälle:
ohne Vermerk sind die IDs 138, 275 und 412, mehrdeutig sind 549 und 686. Noch nicht vorhanden: Abgänger (Status 9).

Unterricht (Test-Stundentafel, keine amtliche): Klassenunterricht mit Kursart PUK, D/M bei der ersten
Klassenleitung, übrige Fächer reihum auf alle Lehrkräfte. D/E/M in Jg. 05–10 stammen von MockFactory (mit
Noten). Jahrgangsübergreifende Kurse (PUT, je Parallelität ca. 25 Schüler, anteilig aus jeder Klasse):
Jg. 04+05 SP/KU/MU `SP-45a1` … (je ca. 13 Schüler 190860 + 13 Schüler 184883, Testfall ADR 0018),
Jg. 01–03 SU `SU-13a1` … (nur 190860), Jg. 07–10 KU `KU-710a1` … (nur 184883). Leistungsdaten nur seriell anlegen: Parallele `POST /schueler/leistungsdaten/create`
liefern sporadisch HTTP 500 (Kollision bei der ID-Vergabe). `POST /kurse/create` lehnt `schueler` und
`weitereLehrer` im Body ab (HTTP 400). `POST /schule/schulen/create` lehnt `schulnummerIntern` ab (setzt der Server
selbst), `schulnummerStatistik` ist nur beim Anlegen erlaubt. Die Schuldatei des Servers
(`GET /schuldatei/schule/{schulnummer}`) liefert amtliche Schuldaten mit Gültigkeitszeiträumen. `idHerkunftSchulformVorherigeSchule` gilt nur für
„sonstige Schulen“ (interne Schulnummer 2…); bei Katalogschulen kommt die Schulform aus dem Katalogeintrag.

Abschluss und Entlassung liegen an zwei Stellen: `PATCH /abschluesse/schueler/lernabschnittsdaten/{idLernabschnitt}`
(`idAbschluss` = Katalog-ID, `idAbschlussart` 1 = erreicht / 2 = ohne, PO in Kurzform `APO-SI20`; der Server
speichert bei der PS `GE/APO-SI20/5-10`) und `PATCH /schueler/{id}/schulbesuch` (`entlassdatumDieseSchule`,
`idEntlassjahrgangDieseSchule`, `idEntlassgrundDieseSchule`, `schluesselAbschlussartAllgemeinbildendDieseSchule` =
einbuchstabiger Statistik-Schlüssel aus dem Abschlusskatalog → `Schueler.Entlassart`).

**Stolperfalle:** `GET /schueler/abschnitt/{id}/auswahlliste` liefert für einen früheren Abschnitt
auch alle Schüler, die dort gar keinen Lernabschnitt haben (2025/2: 905 Einträge statt 80). Die
Schüler eines Abschnitts deshalb über Lernabschnitt bzw. Klasse des Abschnitts bestimmen.

## Genutzte Endpunkte

| Endpunkt | Wo |
|---|---|
| `GET /db/{schema}/schule/stammdaten` | `svwsService.loadSchulstammdaten()` |
| `GET /schule/vermerkarten`, `/schueler/vermerke/vermerkart/{id}`, `/schule/schulen`, `/jahrgaenge`, `/faecher` | Zuordnung Schüler |
| `GET /klassen/details/abschnitt/{id}`, `/kurse/abschnitt/{id}` | Schüler je Klasse, Kurse mit Schülern |
| `GET /schueler/lernabschnittsdaten/{idSchueler}/{idAbschnitt}` (enthält `leistungsdaten`) | Unterricht je Schüler (parallel, 8 gleichzeitig) |
| `GET /lehrer`, `/lehrer/{id}/personaldaten` | Lehrkräfte: Stammschule, Einsatzstatus, Soll |
| `GET/PUT /client/config/SVWS-ASD-Split[/global/schulnummern]` | Schulnummern-Einstellung; PUT-Body ist ein JSON-String → doppelt `JSON.stringify` |
| `GET /config/db/schemata` (Server-Wurzel) | vorhandene Schemata |
| `POST /api/schema/root/create/{schema}` (Root, Body `{user,password}`), `POST /db/{schema}/schule/init/{schulnummer}` (**SVWS-`Admin` ohne Kennwort**, nicht der DB-Benutzer), `POST /db/{schema}/benutzer/{id}/password` (JSON-String) | Statistik-Datenbank anlegen und Admin-Kennwort setzen (ADR 0020) |
| `POST /api/schema/root/user/checkrootprivs`, `GET …/root/user/{user}/exists`, `POST …/root/user/checkpwd` (alle mit Root, Body `{user,password}`, Antwort `true`/`false`) | Zugänge vor dem Anlegen prüfen; DB-Benutzer dürfen mehrfach verwendet werden |
| `GET /api/schema/export/{schema}/sqlite`, `POST /api/schema/root/destroy/{schema}` (Root) | vorhandene Statistik-Datenbank sichern und löschen (ADR 0017/0020) |
| `GET /schule/vermerkarten`, `GET /schueler/vermerke/vermerkart/{id}` | Testdaten-Skripte, später Zuordnung |
| `POST /schule/schuljahresabschnitte/vor-erstem` (ab Server 1.6) | `scripts/testdaten-abschluss.mjs` |

**Nicht nutzen:** `GET /enm/v2/alle` (liefert zwar alles in einer Abfrage, enthält aber Passwort-Hashes und
TOTP-Geheimnisse der Lehrkräfte und nur aktive Schüler). Einen Sammel-Endpunkt für Leistungsdaten gibt es nicht.

## Befehle

```bash
npm run dev          # Vite Dev-Server mit SVWS-Proxy
npx vitest run       # Tests
npm run build        # vue-tsc + Bundle nach dist/
npm run electron:dev # Electron mit gebautem Bundle
```
