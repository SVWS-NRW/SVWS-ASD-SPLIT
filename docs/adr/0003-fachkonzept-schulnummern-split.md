# ADR 0003: Fachkonzept – Aufteilung einer gemeinsamen Datenbank auf mehrere Schulnummern

## Status

Accepted (Grundsätze, Zuordnung, Übertragungsweg) – Datenumfang und Detailfragen werden schrittweise
spezifiziert (siehe „Offene Fragen“)

## Kontext

Einige Schulen in NRW führen mehrere Schulnummern – meist zwei, in seltenen Fällen drei (z. B.
PRIMUS-Schule, Schulverbund, auslaufende und aufbauende Schule). Im Alltag möchten sie **alle
Schüler in einer Datenbank** verwalten: eine Klassenbildung, eine Unterrichtsverteilung, eine
Notenerfassung.

Für die **amtliche Schulstatistik** muss jedoch je Schulnummer abgegeben werden – aus einer
Datenbank, die genau diese Schulnummer trägt und nur deren Schüler enthält.

## Entscheidung

### Begriffe

| Begriff | Bedeutung |
|---|---|
| **Gemeinsame Datenbank** (Quellschema) | SVWS-Schema, in dem der Alltag stattfindet. Seine Schulnummer ist frei wählbar: eine der beteiligten Schulnummern oder eine ganz andere. |
| **Stammschule** | Die Schulnummer, zu der ein Schüler statistisch gehört. |
| **Statistik-Datenbank** (Zielschema) | Ein frisch angelegtes SVWS-Schema je Schulnummer, das nur die Schüler dieser Stammschule enthält und einmalig für die Statistik verwendet wird. |

### Anzahl der Schulnummern

ASD-Split arbeitet mit einer **Liste von Schulnummern (2 oder mehr)**, nicht mit einem festen Paar.
Der Regelfall sind zwei; drei müssen ohne Umbau möglich sein. Datenmodell, Stores und UI sind
deshalb von Anfang an listenbasiert (keine Felder wie `schuleA`/`schuleB`).

### Zuordnung über die Stammschule

* Die Stammschule steht als **Schülervermerk** in der gemeinsamen Datenbank: Je Schulnummer gibt
  es eine Vermerkart, deren Bezeichnung die Schulnummer ist. Gesetzt wird er per Gruppenprozess in SchILD-NRW 3 (Details: ADR 0015).
* ASD-Split pflegt die Zuordnung nicht, sondern zeigt sie an und prüft sie (ADR 0007).

### Übertragungsweg: frisches Schema + Übertragung per REST

* Je Schulnummer wird ein **neues Schema mit dieser Schulnummer** angelegt
  (`/api/schema/create/{schema}/init/{schulnummer}`, privilegierte Anmeldung, ADR 0004).
  Benannt wird es nach der Schulnummer; frühere Stände werden per Sicherung archiviert (ADR 0017).
* Die Daten werden **datensatzweise über die SVWS-REST-API** aus der gemeinsamen Datenbank in die
  Statistik-Datenbanken übertragen; IDs werden dabei neu vergeben und umgeschlüsselt.
* Verworfen: Klon der gemeinsamen Datenbank (SQLite-Export/-Import) mit anschließendem Löschen –
  die Schulnummer eines Schemas lässt sich nicht sauber nachträglich ändern, und ein Klon würde
  alle nicht statistikrelevanten Daten mitschleppen.

### Grundsätze

1. **Die gemeinsame Datenbank wird nur gelesen.** Sie läuft nach der Statistik normal weiter
   (Versetzung, neues Schuljahr usw.) und darf durch ASD-Split nicht verändert werden. Einzige
   Ausnahme: die eigene Client-Einstellung mit den Schulnummern (ADR 0020).
2. **Statistik-Datenbanken sind Momentaufnahmen.** Sie werden für einen Statistik-Termin frisch
   erzeugt, für die Abgabe genutzt und danach verworfen. Beim nächsten Termin entstehen sie neu
   aus dem dann aktuellen Stand – es gibt keine Fortschreibung und keine Rücksynchronisation.
3. **Übertragung ausschließlich über die SVWS-REST-API** (ADR 0004) – kein direkter DB-Zugriff.
4. **Zuordnung vor Übertragung:** Erst wenn jeder relevante Schüler eindeutig einer der
   Schulnummern zugeordnet ist, kann übertragen werden (ADR 0007).
5. **Nachvollziehbarkeit:** Jeder Lauf erzeugt ein Protokoll (übertragene Datensätze je
   Schulnummer, übersprungene Datensätze mit Grund).

### Datenumfang (Rahmen)

In die Statistik-Datenbanken werden übertragen:

* alle **statistikrelevanten Felder** der Schüler (Stammdaten, Lernabschnitte, Abschlüsse usw.)
  sowie die dafür nötigen Kataloge und Schulstammdaten
* die **Lehrkräfte** und eine **Unterrichtsverteilung**, aufgeteilt nach Vorgabe der Anwender (ADR 0018)
* die Schuljahresabschnitte: **aktueller Abschnitt** (1. Halbjahr, Statistik im Oktober) und
  **letzter Abschnitt vor den Sommerferien** für Abgänger und Abschlussschüler (ADR 0016)

Die genaue Feldliste je Bereich wird im Projektverlauf schrittweise festgelegt und jeweils in
einem eigenen ADR dokumentiert.

### Geplanter Ablauf

```
1. Anmeldung an der gemeinsamen Datenbank              ← umgesetzt
2. Schulnummern festlegen, Stammschul-Zuordnung prüfen ← folgt
3. Statistik-Datenbanken anlegen (je Schulnummer)      ← folgt (privilegierte Anmeldung)
4. Kataloge und Schulstammdaten übertragen             ← folgt
5. Schüler, Lehrkräfte, Unterrichtsverteilung          ← folgt
6. Prüfprotokoll / Abgleich der Anzahlen               ← folgt
```

## Entschiedene und offene Fragen

| Frage | Stand |
|---|---|
| Wo steht die Stammschule? | ✅ Vermerkart je Schulnummer (Bezeichnung = Schulnummer) – ADR 0015 |
| Übertragungsweg | ✅ Variante A: frisches Schema + REST (oben) |
| Datenumfang | ✅ Rahmen oben; Feldlisten je Bereich folgen in eigenen ADRs |
| Schuljahresabschnitte | ✅ aktueller Abschnitt + letzter Abschnitt vor den Sommerferien – ADR 0016 |
| Benennung / vorhandene Zielschemata | ✅ Name = Schulnummer, Sicherung vor Neuanlage – ADR 0017 |
| Lehrkräfte und Unterricht | 🟡 nach Vorgabe der Anwender – ADR 0018 (Details offen) |
| Schüler ohne Stammschul-Vermerk | ⏳ offen – ADR 0015 |
| Beteiligte Schulnummern | ✅ aus den Vermerkarten ablesen und bestätigen lassen – ADR 0015 |

## Konsequenzen

* Für Schritt 3 ist eine zweite, privilegierte Anmeldung nötig – getrennt von der Anmeldung an
  der gemeinsamen Datenbank (ADR 0010).
* Detailentscheidungen (Feldumfang je Bereich, Antworten auf die offenen Fragen) ergänzen dieses
  ADR in eigenen ADRs.
