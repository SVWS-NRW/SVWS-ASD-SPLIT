# ADR 0016: Übertragene Schuljahresabschnitte

## Status

Accepted

## Kontext

Die amtliche Schulstatistik wird im **Oktober** erhoben, also im **1. Halbjahr** eines Schuljahres.
Neben dem aktuellen Schülerbestand werden die **Abgänger und Abschlussschüler** des vorigen
Schuljahres gemeldet. Deren Daten stehen im letzten Abschnitt vor den Sommerferien.

## Entscheidung

In jede Statistik-Datenbank werden genau zwei Schuljahresabschnitte übertragen:

| Abschnitt | Bestimmung | Zweck |
|---|---|---|
| **Aktueller Abschnitt** | `idSchuljahresabschnitt` der gemeinsamen Datenbank (1. Halbjahr) | Schülerbestand, Klassen, Unterricht, Lehrkräfte |
| **Vorabschnitt** | Letzter Abschnitt des Vorjahres (`idVorigerAbschnitt`, 2. Halbjahr) | Abgänger und Abschlussschüler |

* Das aktuelle Schuljahr der Statistik-Datenbank ist derselbe Abschnitt wie in der gemeinsamen
  Datenbank.
* Ältere Abschnitte werden nicht übertragen.

## Prüfungen (ADR 0007, Ebene 2)

* Der aktuelle Abschnitt ist ein 1. Halbjahr. Sonst kommt eine Warnung, aber keine Sperre, damit Testläufe möglich bleiben.
* Der Vorabschnitt existiert. Fehlt er, kommt ein Hinweis, dass keine Abgänger und Abschlussschüler gemeldet werden können.

## Konsequenzen

* Zu übertragen sind die Schüler mit Lernabschnitt im aktuellen Abschnitt sowie die Schüler, die
  im Vorabschnitt abgegangen sind oder einen Abschluss erworben haben. Wie diese Menge genau
  bestimmt wird (Status, Entlassdatum, Abschlussdaten), legt das ADR zum Schülerumfang fest.
