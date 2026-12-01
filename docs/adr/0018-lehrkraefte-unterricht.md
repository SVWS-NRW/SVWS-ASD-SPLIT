# ADR 0018: Aufteilung von Lehrkräften und Unterricht

## Status

Proposed – Grundsatz steht, Oberfläche und Datenumfang folgen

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

## Offene Punkte

1. In welchen Feldern stehen Wochenstunden sowie Mehr- und Minderleistung (Personalabschnittsdaten:
   Soll, Anrechnungen, Mehr-/Minderleistung)? Gibt es Plausibilitätsprüfungen?
2. Wird Unterricht mit Schülern mehrerer Schulnummern in jede Datenbank voll übertragen oder nur
   mit den jeweiligen Schülern? Was passiert dabei mit den Wochenstunden des Unterrichts?
3. Wie wird die Vorgabe festgehalten? Nur für den aktuellen Lauf oder als Datei, die sich beim
   nächsten Termin wieder laden lässt?
