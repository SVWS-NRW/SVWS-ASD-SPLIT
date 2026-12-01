# ADR 0013: Einheitliches Design-System für SVWS-Apps

## Status

Accepted (übernommen aus SVWS-Prognos ADR 0017)

## Entscheidung

ASD-Split übernimmt das Design-System der SVWS-App-Familie unverändert:

* PrimeVue 4 mit Aura-Preset, `darkModeSelector: '.dark'`
* **Emerald-Palette** als Primärfarbe, ausschließlich eigene CSS Custom Properties in
  `src/style.css` (`:root` / `:root.dark`) – keine PrimeVue-internen Legacy-Tokens wie
  `--p-surface-ground` (existieren in PrimeVue 4 nicht)
* Body-Hintergrund: Emerald-Gradient wie in allen SVWS-Apps
* Theme-Präferenz `'system' | 'light' | 'dark'` in `localStorage['dark-mode']` – derselbe Schlüssel
  wie in allen SVWS-Apps; `ThemeToggle` in jedem View-Header
* Native Spinbuttons von `input[type=number]` ausgeblendet
* Layout-Muster: zentrierte Anmeldekarte mit `LegalFooter` (Hilfe, Impressum, Datenschutz);
  Dashboard als Kachelraster (Info-Kachel, navigierbare Kacheln, gesperrte Kacheln)

### Farbpalette (Auszug)

| Token | Light | Dark |
|---|---|---|
| `--accent` | `#059669` | `#34d399` |
| `--surface` | `#ffffff` | `#142b25` |
| `--app-ink` | `#1e293b` | `#f1f5f9` |
| `--app-border` | `#cbd5e1` | `#2a4040` |

### ASD-Split-spezifische Tokens

| Token | Verwendung |
|---|---|
| `--split-schule-1` … `--split-schule-3` | Kennfarben der Schulnummern in der Reihenfolge der Schulnummernliste (ADR 0003: zwei, selten drei) |
| `--split-offen` | Schüler ohne / mit mehrdeutiger Zuordnung |

## WCAG

Kontraste nach WCAG AA (Text ≥ 4.5:1, UI-Elemente ≥ 3:1).

## Konsequenzen

* Tokenliste wird manuell mit den Schwester-Apps konsistent gehalten
