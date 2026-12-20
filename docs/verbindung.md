# Verbindung zum SVWS-Server

Die Anmeldung erfolgt an der gemeinsamen Datenbank (Quellschema) des SVWS-Servers.

## Server-URL

Adresse des SVWS-Servers, z. B. `https://svws-server.example.de`. Ohne Protokoll wird `https://` angenommen.
Selbstsignierte Zertifikate werden akzeptiert.

## Schema

- Sobald eine Server-URL eingetragen und der Server erreichbar ist, erscheint das Schema als **Auswahlliste** (erkennbar am Pfeil-Symbol). Die Liste wird ohne Anmeldung vom Server (`/config/db/schemata`) geladen.
- Deaktivierte Schemata fehlen in der Liste.
- **„Andere (manuell eingeben) …“** blendet ein Textfeld ein, in dem der Schemaname von Hand eingetragen wird. Ein vorbelegter Wert, der nicht in der Liste steht, wird automatisch so angezeigt.
- Ist der Server nicht erreichbar oder liefert er keine Liste, bleibt nur das Textfeld.

## Zuletzt verwendete Verbindung

Nach einer erfolgreichen Anmeldung werden **Server-URL und Schema** im Browser-/App-Speicher (`localStorage`) abgelegt und beim nächsten Start vorbelegt.
Benutzername und Passwort werden **nie** gespeichert. Im Entwicklungsmodus haben Werte aus der `.env` Vorrang.
