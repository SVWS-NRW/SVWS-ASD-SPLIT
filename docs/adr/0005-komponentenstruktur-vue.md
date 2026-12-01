# ADR 0005: Strukturierung der Vue-Komponenten

## Status

Accepted (übernommen aus SVWS-Prognos)

## Entscheidung

* Single File Components (`.vue`) mit `<script setup lang="ts">` (Composition API)
* Striktes TypeScript in allen Komponenten
* Gliederung nach Verantwortlichkeiten:

```
src/
├── views/          # Seiten (Routing-Ziele, eine Datei pro Route)
├── components/     # Wiederverwendbare UI-Bausteine (fachliche Unterordner bei Bedarf)
├── stores/         # Pinia Stores
├── services/       # API-Kommunikation und Fachlogik
├── models/         # TypeScript-Typdefinitionen
├── composables/    # Vue Composition Hooks
└── utils/          # Reine Hilfsfunktionen
```

## Views (Stand Grundgerüst)

* `ConnectView.vue` — Anmeldung an der gemeinsamen Datenbank
* `DashboardView.vue` — Startseite mit Kacheln (Datenbank-Info, Arbeitsschritte)

## Konsequenzen

* Komponenten aus SVWS-Import / SVWS-Prognos können ohne Umbau übernommen werden
* Fachlogik (Zuordnung, Übertragung) gehört in `services/`, nicht in Views
