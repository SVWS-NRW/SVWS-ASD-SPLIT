# ADR 0006: State Management mit Pinia

## Status

Accepted (übernommen aus SVWS-Prognos)

## Entscheidung

Pinia (Setup-Stores) als State-Management-Lösung.

## Store-Struktur (Stand Grundgerüst)

* **`authStore`** — Verbindung zur gemeinsamen Datenbank: Server, Schema, Benutzer, Schulnummer,
  Schulform, Schulbezeichnung. **Kein Passwort** – das liegt nur im Closure des API-Clients.
* **`schuljahresabschnittStore`** — Abschnitte der gemeinsamen Datenbank, aktueller Abschnitt

* **`zuordnungStore`** — Stammschulen, Schüler- und Lehrerzeilen, Unterrichtseinheiten der
  Zuordnungsansicht, Ladefortschritt (ADR 0019)

* **`einstellungenStore`** — gespeicherte Schulnummern (globale Client-Konfiguration), Schulkatalog,
  Schulnummern der Vermerkarten (ADR 0020)

Geplant: Store für Übertragungsläufe (Fortschritt, Protokoll).

## Begründung

* Offizielle Empfehlung für Vue 3, volle TypeScript-Unterstützung
* Gleiche Technologiewahl wie die Schwester-Apps

## Konsequenzen

* Datenfluss: API-Call (Service) → Store → Komponente
* Kein Speichern von Credentials in persistentem Storage
* `authStore.disconnect()` leert alle Stores
