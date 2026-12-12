# ADR 0015: Stammschul-Zuordnung über Vermerkarten je Schulnummer

## Status

Accepted

## Kontext

ADR 0003 legt fest, dass jeder Schüler über seine Stammschule einer Schulnummer zugeordnet wird.
Zunächst war das Stammdatenfeld `externeSchulNr` vorgesehen. Der SVWS-Client zeigt es aber nur bei
Schülern mit Status *Extern* an, und es hat dort eine eigene Bedeutung (Schulnummer externer
Schüler). Für aktive Schüler ist es deshalb ungeeignet.

## Entscheidung

* Für **jede beteiligte Schulnummer gibt es eine Vermerkart, deren Bezeichnung genau die
  Schulnummer ist** (6 Ziffern), z. B. `184883` und `190860`.
* Ein Schüler gehört zu der Schulnummer, für die er einen **Vermerk dieser Vermerkart** hat. Inhalt
  und Datum des Vermerks spielen keine Rolle.
* In SchILD-NRW 3 und im SVWS-Client lässt sich so schnell nach Vermerkart filtern. Gesetzt werden
  die Vermerke per Gruppenprozess in SchILD-NRW 3. ASD-Split liest sie nur.
* `externeSchulNr` wird für die Zuordnung **nicht** verwendet.

### Lesen

1. `GET /schule/vermerkarten`: Alle Vermerkarten, deren Bezeichnung (ohne Leerzeichen) aus genau
   6 Ziffern besteht, sind Kandidaten für Stammschulen.
2. ASD-Split zeigt die gefundenen Schulnummern mit ihrer Schüleranzahl an. Erst nach Bestätigung
   gelten sie als **beteiligte Schulnummern** (zwei, selten drei – ADR 0003).
3. `GET /schueler/vermerke/vermerkart/{idVermerkart}` je beteiligter Schulnummer liefert die
   Schüler-IDs.

### Prüfungen (ADR 0007, Ebene 1)

| Befund | Status | Folge |
|---|---|---|
| Keine Vermerkart mit Schulnummer gefunden | – | Hinweis auf Einrichtung in SchILD-NRW 3 |
| Nur eine Schulnummer gefunden | – | Hinweis: mindestens zwei nötig |
| Schüler ohne Vermerk einer beteiligten Schulnummer | offen | Übertragung gesperrt |
| Schüler mit Vermerken mehrerer Schulnummern | mehrdeutig | Übertragung gesperrt |
| Mehrere Vermerke derselben Schulnummer | – | unschädlich, zählt einmal |

Wer geprüft wird, legt ADR 0016 fest: Schüler im aktuellen Abschnitt sowie Abgänger und
Abschlussschüler aus dem Abschnitt vor den Sommerferien.

Bei der Übertragung lassen sich offene und mehrdeutige Schüler nach Bestätigung auslassen (ADR 0021).

## Offene Punkte

1. **Schüler ohne Vermerk:** Gelten sie automatisch als Schüler der Schulnummer der gemeinsamen
   Datenbank, oder bleibt die Übertragung gesperrt (aktuelle Annahme)?

## Konsequenzen

* Die beteiligten Schulnummern müssen nicht in ASD-Split eingegeben werden, sondern ergeben sich
  aus den Vermerkarten.
* Testdaten: `scripts/testdaten-stammschule.mjs` legt die Vermerkarten an und vergibt die Vermerke,
  einschließlich einiger absichtlicher Fehlerfälle.
