# Datenschutzhinweise

## 1. Keine Daten ohne Nutzeraktion

SVWS ASD-Split sendet Daten nur dann an einen Server, wenn Sie sich ausdrücklich mit dem SVWS-Server Ihrer Schule verbinden.

- Die Verbindung zum SVWS-Server wird ausschließlich auf Ihren expliziten Abruf hin hergestellt.
- Daten werden ausschließlich zwischen der App und dem SVWS-Server Ihrer Schule übertragen — es gibt keinen Zwischenserver.

## 2. Keine Speicherung von Zugangsdaten

Benutzername und Passwort werden ausschließlich temporär im Arbeitsspeicher gehalten.

- Es werden **keine** Zugangsdaten (Benutzername, Passwort) in `localStorage`, `sessionStorage`, Cookies oder Dateien gespeichert.
- Nach dem Beenden der App oder einem Seiten-Reload sind alle Zugangsdaten unwiderruflich gelöscht.

## 3. Schutz der Schülerdaten

- SVWS ASD-Split liest Schülerdaten aus der gemeinsamen Datenbank, um sie den Schulnummern zuzuordnen.
- Für die Statistik werden Schülerdaten über die SVWS-Schnittstelle in eine neue Datenbank auf **demselben SVWS-Server** übertragen. Die gemeinsame Datenbank wird dabei nicht verändert.
- Alle geladenen Daten verbleiben ausschließlich im Arbeitsspeicher Ihres Geräts und gehen nach dem Schließen der App verloren.

## 4. Datenhaltung

- Kein Tracking, keine Cookies, keine Drittserver.
- Die Theme-Einstellung (Hell/Dunkel) wird im `localStorage` gespeichert — ohne Bezug zu Schüler- oder Zugangsdaten.
- Nach einer erfolgreichen Anmeldung werden die zuletzt verwendete Server-URL und der Schemaname im `localStorage` gespeichert, um das Anmeldeformular vorzubelegen — ohne Zugangsdaten.

## 5. Empfehlungen

- Arbeiten Sie nach Möglichkeit über eine verschlüsselte `https://`-Verbindung.
- Löschen Sie die für die Statistik erzeugten Datenbanken, sobald die Statistik abgegeben ist.
- Geben Sie Ihren SVWS-Zugang nicht an unbefugte Personen weiter.
