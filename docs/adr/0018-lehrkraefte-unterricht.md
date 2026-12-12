# ADR 0018: Aufteilung von Lehrkräften und Unterricht

## Status

Accepted – automatische Aufteilung umgesetzt (ADR 0021); Vorgabe von Hand offen

## Kontext

In der gemeinsamen Datenbank sitzen Schüler verschiedener Schulnummern in denselben Klassen und
Kursen. Eine Lehrkraft unterrichtet daher oft für mehrere Schulnummern. Die Statistik verlangt je
Schulnummer die Lehrkräfte mit ihren Stunden und eine Unterrichtsverteilung.

## Entscheidung

* Die Aufteilung von Lehrkräften und Stunden ist eine **Vorgabe der Anwenderin bzw. des Anwenders**.
  ASD-Split rechnet sie nicht automatisch aus.
* Als Entscheidungshilfe zeigt ASD-Split je Unterrichtseinheit (Klassen- und Kursunterricht) an,
  **wie viele Schüler welcher Schulnummer** nach der Trennung darin sitzen.
* Jede Lehrkraft wird in die Statistik-Datenbank jeder Schulnummer übertragen, für die sie
  vorgesehen ist. Pro Datenbank wird festgelegt:
  * die **Wochenstunden**. **0 Wochenstunden** in einer Datenbank sind zulässig.
  * alternativ ein Ausgleich über **Mehr- und Minderleistung**
* Eine Unterrichtseinheit wird in die Datenbank jeder Schulnummer übertragen, aus der Schüler
  darin sitzen.

## Gemischter Unterricht (entschieden am 12.12.2026)

* Ein Kurs bzw. Klassenunterricht mit Schülern mehrerer Schulnummern erscheint **in jeder**
  beteiligten Statistik-Datenbank, jeweils mit den eigenen Schülern.
* Die Wochenstunden bekommt die Lehrkraft nur **anteilig oder in einer Datenbank**, damit nichts
  doppelt auf das Pflichtstundensoll zählt. Bei einer Wochenstunde hat der Kurs in einer Datenbank
  1, in der anderen **0** Wochenstunden.
* **Die Schüler behalten in jeder Datenbank die vollen Stunden** (Kurs `wochenstunden`,
  Leistungsdaten). Aufgeteilt werden nur die Lehrerstunden (Kurs `wochenstundenLehrer`, weitere
  Lehrkräfte, Zusatzkräfte).
* Umsetzung: ganze Stunden nach Schüleranteil, Reste werden je Lehrkraft über alle Einheiten
  ausgeglichen.
* Gemischter **Klassenunterricht ohne Kurs** lässt sich nicht teilen, weil die Lehrerstunden in den
  Leistungsdaten der Schüler stehen. Er zählt ganz in einer Datenbank; in den anderen stehen die
  Leistungsdaten ohne Lehrkraft.
* Das Pflichtstundensoll wird mitgeteilt: Jede andere Schulnummer erhält die dort erteilten Stunden,
  die Stammschule den Rest. Die Summe entspricht dem Soll.

## Offene Punkte

1. Soll die Anwenderin bzw. der Anwender die vorgeschlagene Aufteilung ändern können, und wird sie
   für den nächsten Termin gespeichert?
2. Sollen Anrechnungen, Mehr- und Minderleistungen auf die Schulnummern verteilt werden können?
   Derzeit stehen sie nur an der Stammschule.
