# ADR 0012: Clientseitiges Routing

## Status

Accepted (übernommen aus SVWS-Prognos)

## Entscheidung

* Vue Router 4 mit `createWebHashHistory()` – nötig für statisches Hosting und `file://` in Electron
* Routen mit `meta.requiresAuth` sind nur mit Verbindung erreichbar, sonst Umleitung auf `connect`
* Unbekannte Pfade → `/connect`

## Routen (Stand Grundgerüst)

| Name | Pfad | View | Auth |
|---|---|---|---|
| `connect` | `/connect` | ConnectView | Nein |
| `dashboard` | `/` | DashboardView | Ja |
| `zuordnung` | `/zuordnung` | ZuordnungView (Reiter Schüler / Lehrkräfte, ADR 0019) | Ja |
| `statistikdb` | `/statistik-datenbanken` | StatistikDbView (ADR 0020) | Ja |
| `einstellungen` | `/einstellungen` | EinstellungenView – Schulnummern (ADR 0020) | Ja |

Weitere Routen (Übertragung, Protokoll) folgen mit den Fach-ADRs.

## Konsequenzen

* Ein Reload verliert die Verbindung (ADR 0010) und führt zurück zur Anmeldung
