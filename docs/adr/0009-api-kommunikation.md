# ADR 0009: Kapselung der API-Kommunikation

## Status

Accepted (übernommen aus SVWS-Prognos)

## Entscheidung

```
services/
├── apiClient.ts      # Axios-Instanzen, Basic-Auth-Header, Dev-Proxy
└── svwsService.ts    # REST-Aufrufe gegen SVWS inkl. Mapping auf interne Modelle
```

**`apiClient.ts`**
* `createApiClient(baseUrl, schema, user, pass)` erzeugt eine Instanz für `/db/{schema}` und eine
  für die Server-Wurzel; Timeout 30 s
* Im Dev-Server (Browser) über `/svws-proxy` + Header `X-Proxy-Target`, in Electron und im
  Produktions-Build direkt
* `destroyApiClient()` beim Abmelden

**`svwsService.ts`**
* Eine Funktion pro Endpunkt; Rückgabe als typisierte interne Modelle, Mapping als eigene
  reine Funktion (testbar, z. B. `mapSchulstammdaten`)

## Erweiterung für ASD-Split

Für die Statistik-Datenbanken werden **zusätzliche, benannte Clients** benötigt (Quelle, je Ziel,
privilegiert). Der Client der gemeinsamen Datenbank bleibt `getApiClient()`; Zielclients werden
mit dem Fach-ADR zur Übertragung ergänzt.

## Konsequenzen

* Kein Code außerhalb von `services/` ruft Axios direkt auf
* Neue Endpunkte werden ausschließlich in Services ergänzt
