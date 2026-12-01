# ADR 0007: Validierungsstrategie

## Status

Accepted (Struktur aus SVWS-Prognos übernommen, Inhalte an ASD-Split angepasst)

## Kontext

Eine fehlerhafte Aufteilung führt zu falschen Statistikdaten. Vor einer Übertragung muss daher
sichergestellt sein, dass die Zuordnung vollständig und eindeutig ist und die Zielumgebung bereit ist.

## Entscheidung

Validierung auf drei Ebenen:

**Ebene 1 — Datenvollständigkeit (nach dem Laden der gemeinsamen Datenbank)**
* Jeder relevante Schüler hat genau eine Stammschule
* Ergebnis: Liste nicht zugeordneter / mehrdeutiger Schüler, sichtbar vor jedem weiteren Schritt

**Ebene 2 — Vorbedingungen (vor der Übertragung)**
* Zielschemata existieren bzw. können angelegt werden, Schulnummern stimmen
* Benötigte Kataloge/Stammdaten sind im Ziel vorhanden
* Ergebnis: Blockade der Übertragung mit konkretem Hinweis

**Ebene 3 — Ergebnisprüfung (nach der Übertragung)**
* Anzahl übertragener Schüler je Schulnummer = Anzahl zugeordneter Schüler
* HTTP-Fehler einzelner Datensätze erscheinen im Protokoll als strukturierter `AppError`

## Konsequenzen

* Validierungslogik als reine Funktionen in `services/` (testbar mit Vitest)
* Die UI zeigt den Validierungsstatus je Schüler (Ampel), keine kryptischen Fehlermeldungen
