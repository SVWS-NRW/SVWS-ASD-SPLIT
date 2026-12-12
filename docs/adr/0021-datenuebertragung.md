# ADR 0021: Übertragung in die Statistik-Datenbanken

## Status

Accepted – Grundgerüst, Lehrkräfte, Klassen, Kurse, Schüler und Unterricht umgesetzt

## Kontext

ADR 0003 legt fest, dass die Daten datensatzweise über die REST-API übertragen und dabei die IDs
umgeschlüsselt werden. Die Initialisierung eines Schemas legt nur den aktuellen Abschnitt, Kataloge
und schulformabhängig Jahrgänge und Fächer an.

## Entscheidung

### Ablauf

Je Statistik-Datenbank wird in der Ansicht „Statistik-Datenbanken“ übertragen. Abgefragt wird nur das
Kennwort des SVWS-Benutzers `Admin` des Ziels; es wird nicht gespeichert. „Prüfen“ liest die
gemeinsame Datenbank und zeigt den Umfang, „Übertragen“ schreibt.

Vorbedingungen (ADR 0007): Schulnummer und aktueller Abschnitt des Ziels passen, das Ziel enthält noch
keine Lehrkräfte und Klassen. Sonst muss die Datenbank neu angelegt werden. Eine Fortsetzung eines
abgebrochenen Laufs gibt es nicht.

### Schüler ohne eindeutige Stammschule

Abweichend von ADR 0015 (bisher: Übertragung gesperrt) werden Schüler ohne oder mit mehrdeutigem
Vermerk **nach ausdrücklicher Bestätigung ausgelassen** und protokolliert.

### Umfang

| Bereich | Übertragen |
|---|---|
| Abschnitte | Vorabschnitt wird angelegt (`POST /schule/schuljahresabschnitte/vor-erstem`) |
| Schulstammdaten | Unterrichtsdauer und Ganztag; alles andere stammt aus der Initialisierung |
| Kataloge | Nur benötigte Einträge, abgeglichen über fachliche Schlüssel: Jahrgänge, Fächer, Religionen, Entlassgründe, Kindergärten, Förderschwerpunkte, Schulen, Orte |
| Lehrkräfte | Stammdaten ohne Kontaktdaten und Foto, Personaldaten, Abschnittsdaten, Lehrämter, Lehrbefähigungen, Fachrichtungen, Unterrichtsfächer, Leitungsfunktionen (in jeder Datenbank), Anrechnungen, Mehr- und Minderleistungen (nur an der Stammschule) |
| Klassen | Klassen mit mindestens einem übertragenen Schüler, mit Klassenleitungen |
| Kurse | Kurse mit mindestens einem übertragenen Schüler, mit weiteren Lehrkräften |
| Unterricht | Leistungsdaten: Fach, Kurs, Kursart, Lehrkraft, Wochenstunden, Zusatzkraft; ohne Noten und Fehlstunden |
| Schüler | Stammdaten ohne Kontaktdaten, Foto und Ausweis, Lernabschnitt, Schulbesuch, Sprachbelegungen, Abschlüsse (Vorabschnitt) |

Im Vorabschnitt werden nur Abschluss- und Abgangsschüler übertragen (ADR 0016).

### Lehrkräfte und Stunden

Eine Lehrkraft kommt in eine Statistik-Datenbank, wenn sie dort ihre Stammschule hat, den
Einsatzstatus A trägt, dort unterrichtet, eine übertragene Klasse leitet oder zur Schulleitung gehört. Die Stunden werden nach
ADR 0018 aufgeteilt. Außerhalb der Stammschule erhält sie Einsatzstatus B, an der Stammschule bei
Unterricht an anderen Schulnummern Status A.

### Technik

* Planung als reine Funktionen in `services/uebertragungPlan.ts` und `services/unterrichtPlan.ts` (+ Tests), Ausführung in
  `services/uebertragung.ts`, Oberfläche `components/statistik/UebertragungDialog.vue`.
* Lesen parallel (8), **Schreiben nacheinander** (sonst Kollisionen bei der ID-Vergabe).
* Fehler einzelner Datensätze landen im Protokoll (speicherbar als Textdatei). Abgebrochen wird nur
  bei abgelehnter Anmeldung oder nicht erreichbarem Server.

### Eigenheiten der API (Server 1.6.0-SNAPSHOT)

* `POST /schueler/create` legt den Lernabschnitt an, `POST /lehrer/create` die Abschnittsdaten:
  danach wird gepatcht.
* `stammschulnummer` einer Lehrkraft muss im Katalog Schulen des Ziels stehen.
* Lehramt ohne `fachrichtungen`/`lehrbefaehigungen` anlegen; Unterrichtsfach ohne `istKLehrer`.
* `idVersetzungsvermerk = -1` wird beim Schreiben abgelehnt.
* Abschlussdaten lassen sich für die Schulform G nicht lesen.

## Offen

* Aufteilung der Stunden von Hand ändern (ADR 0018)
* Schulinterne Funktionen der Lehrkräfte
* Merkmale, bisher besuchte Schulen
* Schüler ohne Klasse im Abschnitt werden nicht erfasst (wie in der Zuordnungsansicht)
