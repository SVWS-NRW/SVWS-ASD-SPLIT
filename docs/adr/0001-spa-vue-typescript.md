# ADR 0001: Verwendung von Vue.js mit TypeScript für SPA

## Status

Accepted (übernommen aus SVWS-Prognos / SVWS-Import)

## Kontext

SVWS ASD-Split soll vollständig im Browser bzw. als Electron-App laufen (Single Page Application)
und ohne eigenes Backend ausgeliefert werden. Die App richtet sich an Schulverwaltungspersonal von
Schulen mit mehreren Schulnummern in NRW (meist zwei, selten drei), die im Alltag mit einer gemeinsamen SVWS-Datenbank arbeiten
und für die amtliche Schulstatistik je Schulnummer eine eigene Datenbank benötigen.

Die Entscheidung folgt bewusst SVWS-Import, SVWS-Prognos und SVWS-Abschlussberechnungen, damit alle
Apps der Produktfamilie dieselbe technische Grundlage teilen.

## Entscheidung

Die Anwendung wird als SPA mit Vue 3 und TypeScript umgesetzt.

## Begründung

* Klare Komponentenstruktur mit Single File Components
* TypeScript erhöht die Typsicherheit – wichtig, weil Daten zwischen mehreren Datenbanken
  übertragen und IDs umgeschlüsselt werden
* Gleiche Technologiebasis wie die Schwester-Apps – Wissen, Komponenten und Patterns sind übertragbar

## Alternativen

* React → mehr Boilerplate, abweichend von der Produktfamilie
* Angular → zu schwergewichtig für den Anwendungsfall
* Vanilla JS → nicht wartbar bei einer mehrstufigen Datenübertragung

## Konsequenzen

* Build-Prozess notwendig (Vite, siehe ADR 0002)
* Strukturierung in Komponenten, Services und Stores (ADR 0005, 0011)
