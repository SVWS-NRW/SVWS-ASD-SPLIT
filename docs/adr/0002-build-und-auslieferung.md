# ADR 0002: Build-Prozess und Auslieferung

## Status

Accepted (übernommen aus SVWS-Prognos / SVWS-Import)

## Kontext

SVWS ASD-Split soll – wie die Schwester-Apps – sowohl als Desktop-Anwendung als auch als statisches
Web-Bundle ausgeliefert werden.

## Entscheidung

**Web-Bundle (statisch)**
* Build über `npm run build` → `dist/` (`index.html` + `assets/`)
* Ausgabe als IIFE-Bundle ohne `type="module"`, damit `index.html` auch per `file://` startet
* Deploybar auf beliebigem Webserver

**Desktop-App (Electron, ADR 0014)**
* Linux: AppImage, Windows: NSIS-Installer
* Electron korrigiert die CORS-Header des SVWS-Servers im Main Process

**Release**
* `npm run release [patch|minor|major]` → Version erhöhen, AppImage + NSIS + Web-ZIP bauen,
  Commit und Tag pushen, GitHub-Release-Entwurf anlegen (`scripts/release.mjs`, identisch zu Prognos)

**Entwicklung**
* `npm run dev` startet Vite mit dem Middleware-Proxy `/svws-proxy` (`vite.config.ts`), der
  Anfragen an die im Header `X-Proxy-Target` genannte Server-URL weiterreicht

## Begründung

* Schulen mit restriktiver IT können die Desktop-App ohne Serverinfrastruktur nutzen
* Bewährtes Verfahren aus SVWS-Import und SVWS-Prognos

## Konsequenzen

* Routing clientseitig mit Hash-History (ADR 0012)
* API-Zugriffe direkt aus Browser / Electron zum SVWS-Server
