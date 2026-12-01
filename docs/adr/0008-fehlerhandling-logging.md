# ADR 0008: Fehlerhandling und Logging im Frontend

## Status

Accepted (übernommen aus SVWS-Prognos)

## Entscheidung

* Zentraler Error-Service (`services/errorService.ts`): `toAppError()` und `useErrorService()`
* Strukturierter `AppError`-Typ (`models/AppError.ts`) mit Klassifizierung
* Benutzermeldungen auf Deutsch über PrimeVue-Toasts, technische Details nur in der Konsole
* Zugangsdaten erscheinen nie in Logs oder Meldungen

## Fehlerklassen

| Typ | Beispiel |
|---|---|
| `network` | SVWS-Server nicht erreichbar |
| `auth` | Ungültige Zugangsdaten, fehlende Rechte (401/403) |
| `api` | HTTP 4xx/5xx der SVWS-REST-API |
| `validation` | Schüler ohne Stammschule, Zielschema fehlt |
| `migration` | Datensatz konnte nicht in die Statistik-Datenbank übertragen werden |
| `unexpected` | Unbekannte Laufzeitfehler |

## Konsequenzen

* Fehler einzelner Datensätze brechen einen Übertragungslauf nicht ab, sondern landen im Protokoll
