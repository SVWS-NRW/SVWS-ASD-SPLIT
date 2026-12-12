# ADR 0020: Schulnummern-Einstellung und Anlegen der Statistik-Datenbanken

## Status

Accepted – Anlegen, Initialisieren sowie Sichern und Neuanlegen vorhandener Schemata; die
Übertragung der Daten folgt

## Kontext

ADR 0003 und 0017 legen fest: Für jede Schulnummer wird ein frisches Schema angelegt, das nach der
Schulnummer benannt und mit ihr initialisiert wird. Dafür braucht ASD-Split:

* die verbindliche Liste der echten Schulnummern,
* einen privilegierten Zugang (MariaDB-Root) zum Anlegen der Schemata,
* einen Datenbank-Benutzer je Statistik-Datenbank.

## Entscheidung

### Schulnummern als globale Einstellung der gemeinsamen Datenbank

* Die Schulnummern werden in der **globalen Client-Konfiguration** der gemeinsamen Datenbank
  gespeichert: App `SVWS-ASD-Split`, Schlüssel `schulnummern`, Wert JSON-Array, z. B.
  `["184883","190860"]` (`PUT /db/{schema}/client/config/SVWS-ASD-Split/global/schulnummern`).
* Die Liste gilt für alle Benutzer der gemeinsamen Datenbank und lässt sich in der Ansicht
  **Einstellungen** bearbeiten: hinzufügen, entfernen, aus den Stammschul-Vermerkarten übernehmen.
* Die Ansicht zeigt je Schulnummer den Katalogeintrag (Kürzel, Kurzbezeichnung) und ob eine
  Vermerkart dafür existiert (ADR 0015).
* Das ist die einzige Ausnahme vom Grundsatz „gemeinsame Datenbank nur lesen“ (ADR 0003): Es wird
  nur die eigene Client-Konfiguration geschrieben, keine Schul- oder Schülerdaten.

### Anlegen (Ansicht „Statistik-Datenbanken“)

Je Schulnummer zeigt eine Karte Zielschema (= Schulnummer) und Status (vorhanden / noch nicht
angelegt / gesperrt). Gesperrt ist ein Ziel, wenn es so heißt wie die gemeinsame Datenbank.
Vorhandene Schemata lassen sich sichern und neu anlegen (siehe unten).

„Anlegen…“ öffnet einen Dialog und fragt ab:

| Zugang | Zweck | Speicherung |
|---|---|---|
| **MariaDB-Root** (Benutzer, Kennwort) | `POST /api/schema/root/create/{schema}` | nirgends: nur im Formular und im Einmal-Client des Vorgangs (Verwerfen siehe unten) |
| **Datenbank-Benutzer der Statistik-Datenbank** (Benutzer, Kennwort ×2) | MariaDB-Benutzer des neuen Schemas (AdminClient, Sicherungen) | nirgends: Die Schule muss ihn notieren |
| **Admin-Kennwort** (×2) | Kennwort des SVWS-Benutzers `Admin` der Statistik-Datenbank | nirgends: Die Schule muss es notieren |

Ablauf mit Fortschrittsanzeige je Schritt:

0. **Zugänge prüfen**, bevor etwas angelegt wird (alle Aufrufe mit Root, Body jeweils
   `{ user, password }`):
   * `POST /api/schema/root/user/checkrootprivs`: Root-Kennwort richtig und Root-Rechte vorhanden
     (SUPER, CREATE USER, GRANT OPTION)?
   * `GET /api/schema/root/user/{user}/exists`: Gibt es den Datenbank-Benutzer schon? Ein Benutzer
     darf für mehrere Statistik-Datenbanken verwendet werden.
   * Falls ja: `POST /api/schema/root/user/checkpwd`, um zu prüfen, ob das eingegebene Kennwort
     stimmt. Sonst bekäme man beim Anlegen eine irreführende Fehlermeldung.

   1. `POST /api/schema/root/create/{schulnummer}` (Root), Body `{ user, password }` des
   Datenbank-Benutzers (neu oder vorhanden). 2. `POST /db/{schulnummer}/schule/init/{schulnummer}` als SVWS-Benutzer **`Admin` ohne Kennwort**.
   Mit dem Datenbank-Benutzer klappt die Anmeldung nicht (getestet am 01.12.2026). Die Schuldaten
   kommen aus dem Schulkatalog des Servers.
3. Kennwort von `Admin` setzen: `GET /db/{schema}/benutzer` (Eintrag mit `name` = `Admin`), dann
   `POST /db/{schema}/benutzer/{id}/password`; der Body ist ein JSON-String.
4. `GET /db/{schulnummer}/schule/stammdaten` als `Admin` mit dem neuen Kennwort, um zu prüfen, ob
   die Datenbank die richtige Schulnummer meldet.

Alle Schritte laufen **in einem Durchgang**. Die Initialisierung folgt direkt auf das Anlegen, einen
eigenen Modus „Einrichtung fortsetzen“ gibt es nicht. Ein vorhandenes Schema zeigt die Karte als
„angelegt“. Ob es eingerichtet ist, lässt sich ohne Zugangsdaten nicht zuverlässig erkennen.
Scheitert ein Schritt, nachdem das Schema angelegt ist, wird es über „Neu anlegen“ ersetzt.

### Vorhandenes Schema sichern und neu anlegen (ADR 0017)

„Neu anlegen…“ öffnet denselben Dialog, zusätzlich mit:

* **Sicherung herunterladen** (Root): `GET /api/schema/export/{schema}/sqlite`, Dateiname
  `{schema}_sicherung_JJJJMMTT_HHMM.sqlite`. Ein eigener Knopf vor dem Löschen, denn ob die Datei
  gespeichert wurde, kann die App nicht feststellen.
* **Bestätigung** per Häkchen. Ohne sie bleibt „Löschen und neu anlegen“ gesperrt.

Der Lauf prüft zuerst die Zugänge und löscht dann mit `POST /api/schema/root/destroy/{schema}`.
Danach folgen dieselben Schritte wie beim Anlegen. Gelöscht wird nur ein Schema, dessen Name eine
eingestellte Schulnummer ist und das nicht die gemeinsame Datenbank ist.

Prüfungen vor dem Absenden: Pflichtfelder ausgefüllt, Benutzername nur `[A-Za-z0-9_]` (höchstens
32 Zeichen) und nicht `root`, Kennwörter mindestens 8 Zeichen, Wiederholungen stimmen überein.
Fehlermeldungen enthalten nie Zugangsdaten (ADR 0008/0010).

Scheitert ein Lauf, ohne etwas verändert zu haben (z. B. falsches Kennwort bei der Prüfung), bleiben
die Eingaben im Dialog stehen und lassen sich korrigieren. Nach dem Löschen oder Anlegen eines Schemas
und beim Schließen des Dialogs werden die Kennwörter verworfen.

### Technik

* `createZugangsClient(baseUrl, benutzer, kennwort)` in `services/apiClient.ts` erzeugt einen
  Axios-Client mit eigenen Zugangsdaten an der Server-Wurzel. Er wird nicht gespeichert, im
  Dev-Server läuft er über `/svws-proxy`.
* Fachlogik in `services/statistikDb.ts` (+ Test), Einstellungen in `stores/einstellungen.ts`.

## Geplant

* **Später:** Sicherung und Neuanlage mit dem Admin-Kennwort der jeweiligen Schule, sodass beim
  Neuanlegen keine Datenbank-Zugänge mehr abgefragt werden müssen.
* Schritte 4 und 5 aus ADR 0003: Kataloge, Schulstammdaten, Schüler, Lehrkräfte, Unterricht
  übertragen.

## Konsequenzen

* Die Root-Zugangsdaten werden bei jedem Anlegen neu abgefragt.
* Wer den Datenbank-Benutzer einer Statistik-Datenbank verliert, kann ihn nur über die
  MariaDB-Verwaltung oder durch Neuanlegen zurückbekommen.
