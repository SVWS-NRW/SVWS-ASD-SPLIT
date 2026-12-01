# ADR 0017: Benennung der Zielschemata und Archivierung

## Status

Accepted

## Entscheidung

* Jede Statistik-Datenbank wird **nach der echten Schulnummer benannt**, z. B. Schema `123456` für
  Schulnummer 123456. So ist eindeutig, welche Datenbank zu welcher Statistikmeldung gehört.
* Das Schema wird mit dieser Schulnummer initialisiert:
  `POST /api/schema/create/{schulnummer}/init/{schulnummer}` (privilegierte Anmeldung).
* **Existiert das Schema schon** (z. B. vom letzten Statistik-Termin), gilt:
  1. ASD-Split bietet an, eine **Sicherung** zu exportieren
     (`GET /api/schema/export/{schema}/sqlite`, Datei-Download).
  2. Erst nach Bestätigung wird das alte Schema gelöscht (`/api/schema/root/destroy/{schema}`)
     und neu angelegt.
  3. Ohne Bestätigung bricht der Lauf für diese Schulnummer ab.
* Das Schema der gemeinsamen Datenbank darf nie Ziel sein. Ist sein Name gleich einer der
  Schulnummern, bricht ASD-Split ab.

Umsetzung des Anlegens: ADR 0020.

## Begründung

* Statistik-Datenbanken sind Momentaufnahmen (ADR 0003). Ältere Stände werden archiviert, nicht
  fortgeschrieben.
* Mit der SQLite-Sicherung lässt sich ein früherer Stand bei Rückfragen des Statistikamts wieder
  einspielen (`/api/schema/import/{schema}/sqlite`).

## Konsequenzen

* Vor der Umsetzung ist zu prüfen, ob der Server Schemanamen akzeptiert, die nur aus Ziffern
  bestehen. Falls nicht, gilt das Muster `s{schulnummer}` und dieses ADR wird angepasst.
