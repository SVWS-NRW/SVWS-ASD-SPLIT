# ADR 0019: Ansicht „Stammschul-Zuordnung“ (Schüler und Lehrkräfte)

## Status

Accepted

## Kontext

Vor jeder Übertragung muss die Schule sehen, welche Schüler und Lehrkräfte zu welcher Schulnummer
gehören (ADR 0003, 0015, 0018). Bei Lehrkräften ist das schwieriger: Sie unterrichten oft an beiden
Schulnummern (Teilabordnung), und genau das bestimmt später ihre Stunden in den
Statistik-Datenbanken.

## Entscheidung

### Aufbau

* Route `/zuordnung` (Dashboard-Kachel „Stammschul-Zuordnung“), Kopfzeile wie in den
  Schwester-Apps (Zurück, Titel, Abschnitt, Neu laden, Theme).
* Zwei Reiter: **Schüler** und **Lehrkräfte**. Beide zeigen nur an und prüfen, sie ändern nichts
  (ADR 0003, Grundsatz 1).
* Jede beteiligte Schulnummer hat eine feste Kennfarbe (`--split-schule-1` … `-3`, ADR 0013).
  Kürzel und Kurzbezeichnung kommen aus dem Katalog „Schulen“, sonst nur die Schulnummer.

### Reiter Schüler

* **Kacheln** je Schulnummer (Anzahl aktueller Abschnitt + Abschlüsse/Abgänge Vorabschnitt) sowie
  „offen“ und „mehrdeutig“. Ein Klick auf eine Kachel filtert die Liste.
* **Übersicht nach Jahrgang:** Jahrgänge × Schulnummern (+ offen, mehrdeutig, Summe), dazu eine
  Zeile für die Abschluss-/Abgangsschüler des Vorabschnitts (ADR 0016).
* **Liste** mit Filtern (Abschnitt, Zuordnung, Klasse, Name).
* Schüler eines Abschnitts werden über die Klassen des Abschnitts bestimmt
  (`/klassen/details/abschnitt/{id}`), nicht über die Auswahlliste. Aus dem Vorabschnitt zählen
  nur Schüler mit Status 8 (Abschluss) oder 9 (Abgang).

### Reiter Lehrkräfte

* **Stammschule** einer Lehrkraft = Feld `stammschulnummer` ihrer Personalabschnittsdaten im
  aktuellen Abschnitt. Einsatzstatus und Pflichtstundensoll werden mit angezeigt.
* **Unterrichtseinheiten:** Klassenunterricht (Klasse + Fach + Lehrkraft) und Kurse des aktuellen
  Abschnitts. Für jede Einheit wird gezählt, wie viele Schüler welcher Schulnummer darin sitzen.
* **Stunden je Schulnummer:** Die Wochenstunden einer Einheit werden anteilig nach der
  Schülerzahl auf die Schulnummern verteilt. Das ist ein **rechnerischer Vorschlag**. Die
  verbindliche Aufteilung legt die Anwenderin bzw. der Anwender später fest (ADR 0018).
* **Teilabordnung** = rechnerische Stunden an einer anderen Schulnummer als der Stammschule.
  Sichtbar gemacht durch:
  * die **Abordnungsmatrix** (Stammschule × Einsatz-Schulnummer, Stunden und Anzahl Lehrkräfte);
    außerhalb der Diagonale stehen die Teilabordnungen,
  * einen **Stundenbalken** je Lehrkraft in den Farben der Schulnummern,
  * die Spalte „Teilabordnung“ (z. B. „→ 190860: 4,5 Std.“),
  * eine aufklappbare Liste der Unterrichtseinheiten je Lehrkraft.
* **Hinweise** (ADR 0007, Ebene 1):
  * Stammschule fehlt oder gehört nicht zu den beteiligten Schulnummern
  * Einsatzstatus „Stammschule, nur hier tätig“, aber Unterricht an einer anderen Schulnummer
  * Einsatzstatus „auch an anderen Schulen tätig“, aber kein Unterricht an einer anderen
    Schulnummer
  * Unterricht mit Schülern ohne eindeutige Stammschule

### Laden

* Schüler: Vermerkarten, Vermerke je Schulnummer, Klassen beider Abschnitte (wenige Abfragen).
* Lehrkräfte (erst beim Öffnen des Reiters): Lehrerliste, Personaldaten je Lehrkraft, Kurse und
  die Lernabschnittsdaten (mit Leistungsdaten) je Schüler. Es gibt keinen Sammel-Endpunkt für
  Leistungsdaten. Deshalb wird parallel geladen (8 gleichzeitige Lesezugriffe) und der
  Fortschritt angezeigt.
* Der ENM-Export (`/enm/v2/alle`) würde alles in einer Abfrage liefern. Er wird aber **nicht**
  genutzt, weil er Passwort-Hashes und TOTP-Geheimnisse der Lehrkräfte enthält. Außerdem enthält er nur aktive Schüler.

## Konsequenzen

* Die Fachlogik (Zuordnung, Einheiten, Stundenanteile, Hinweise) liegt als reine Funktionen in
  `services/zuordnung.ts` und ist mit Vitest getestet.
* Die geladenen Daten bleiben bis zum Abmelden oder „Neu laden“ im `zuordnungStore`.
