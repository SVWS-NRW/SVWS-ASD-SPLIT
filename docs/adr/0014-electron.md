# ADR 0014: Electron-Konfiguration

## Status

Accepted (übernommen aus SVWS-Prognos ADR 0019)

## Entscheidung

* Hauptprozess `electron/main.cjs` (unverändert aus Prognos):
  * ersetzt `access-control-allow-origin: *` des SVWS-Servers durch die tatsächliche Origin
  * akzeptiert selbstsignierte Zertifikate des SVWS-Servers
  * Menü Datei/Ansicht, Zoom per Strg +/−/0, Fenster startet maximiert
* `electron-builder`: AppImage (Linux), NSIS (Windows), DMG (macOS)
* NSIS: `oneClick`, Desktop- und Startmenü-Verknüpfung, Startmenü-Ordner **SVWS**
* App-ID `de.skinwalker.svws-asd-split`, Produktname „SVWS ASD-Split“

### Icon

| Datei | Inhalt |
|---|---|
| `build/icon.svg` | Quelle: Violett `#3B1F5C → #6D3FA8`, eine Datenbank teilt sich in zwei (weiß / gold), Schriftzug „ASD-SPLIT“ |
| `build/icon.png` | 256×256 RGBA, für alle Plattformen (kein `.ico`) |

```bash
inkscape "$PWD/build/icon.svg" --export-type=png \
  --export-filename="$PWD/build/icon.png" --export-width=256 --export-height=256
```

Inkscape (Snap) braucht absolute Pfade, sonst entsteht stillschweigend keine Datei.

## Konsequenzen

* Alle SVWS-Apps erscheinen im Windows-Startmenü gemeinsam unter **SVWS**
