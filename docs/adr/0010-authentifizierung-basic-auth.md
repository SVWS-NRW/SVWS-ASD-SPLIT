# ADR 0010: Authentifizierung mit Basic Auth

## Status

Accepted (übernommen aus SVWS-Prognos)

## Entscheidung

* Benutzername und Passwort nur im Arbeitsspeicher – kein LocalStorage, kein SessionStorage,
  keine Dateien. Das Passwort liegt ausschließlich im Closure des API-Clients.
* `Authorization: Basic {base64(user:pass)}` in jedem Request
* Abmelden zerstört den API-Client und leert alle Stores
* Credentials werden niemals geloggt

## Anmeldeablauf (gemeinsame Datenbank)

1. Nutzer gibt Server-URL, Schema, Benutzername und Passwort in `ConnectView` ein
2. Test-Request `GET /db/{schema}/schule/stammdaten`
3. Erfolg: `authStore` übernimmt Verbindungsdaten und Schulnummer, Weiterleitung zum Dashboard
4. Misserfolg: API-Client wird verworfen, Fehlermeldung, keine Speicherung

## Weitere Anmeldungen (geplant, ADR 0003)

Für das Anlegen der Statistik-Datenbanken ist eine zweite Anmeldung mit einem privilegierten
Datenbank-Benutzer nötig. Sie folgt denselben Regeln (nur im Arbeitsspeicher, nie geloggt) und
wird erst im entsprechenden Arbeitsschritt abgefragt.

## Konsequenzen

* Anmeldung bei jedem App-Start bzw. Reload neu
* `.env` kann im Dev-Server das Formular vorbelegen
  (`VITE_SVWS_URL`, `VITE_SVWS_SCHEMA`, `VITE_SVWS_USERNAME`, `VITE_SVWS_PASSWORD`);
  im Produktions-Build wird nichts vorbelegt
