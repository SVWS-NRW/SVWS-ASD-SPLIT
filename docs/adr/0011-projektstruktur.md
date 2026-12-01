# ADR 0011: Projektstruktur

## Status

Accepted (übernommen aus SVWS-Prognos)

## Entscheidung

```
├── build/              # App-Icon (icon.svg, icon.png 256×256)
├── data/openAPI/       # Snapshots der SVWS-Schnittstelle (server.json, allinone.json)
├── docs/
│   ├── adr/            # Architekturentscheidungen + memory.md
│   └── datenschutz.md  # wird in der App angezeigt (LegalFooter)
├── electron/main.cjs   # Electron-Hauptprozess
├── public/             # impressum.example.js (→ impressum.js beim Betreiber)
├── scripts/release.mjs # Release-Ablauf
└── src/
    ├── App.vue, main.ts, style.css
    ├── views/  components/  stores/  services/  models/  composables/  utils/
    └── router/index.ts
```

## Konsequenzen

* Gleiche Grundstruktur wie SVWS-Prognos und SVWS-Import
* Fachlogik der Aufteilung (Zuordnung, Übertragung, Abgleich) entsteht in `services/` mit
  Vitest-Tests daneben (`*.test.ts`)
