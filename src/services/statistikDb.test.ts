import { describe, expect, it, vi } from 'vitest'
import { AxiosError, AxiosHeaders } from 'axios'
import { fehlertext, istSchulnummer, normalisiereSchulnummern, parseSchulnummern, pruefeEingaben, pruefeZugaengeAmServer, zielStatus, legeStatistikDatenbankAn, sichereStatistikDatenbank } from './statistikDb'
import type { AxiosInstance } from 'axios'

// Einmal-Clients für den Test von legeStatistikDatenbankAn austauschbar machen
const zugang = vi.hoisted(() => ({ fabrik: null as null | ((benutzer: string, kennwort: string) => unknown) }))
vi.mock('./apiClient', () => ({
  createZugangsClient: (_url: string, benutzer: string, kennwort: string) => zugang.fabrik!(benutzer, kennwort),
  getApiClient: () => { throw new Error('nicht im Test') },
  getRootClient: () => { throw new Error('nicht im Test') },
}))

describe('Schulnummern-Einstellung', () => {
  it('erkennt 6-stellige Schulnummern', () => {
    expect(istSchulnummer('184883')).toBe(true)
    expect(istSchulnummer(' 190860 ')).toBe(true)
    expect(istSchulnummer('12345')).toBe(false)
    expect(istSchulnummer('18488A')).toBe(false)
  })

  it('normalisiert: trimmt, entfernt Ungültiges und Doppeltes, sortiert', () => {
    expect(normalisiereSchulnummern(['190860', ' 184883', 'x', '190860'])).toEqual(['184883', '190860'])
  })

  it('liest den gespeicherten Wert robust', () => {
    expect(parseSchulnummern('["190860","184883"]')).toEqual(['184883', '190860'])
    expect(parseSchulnummern('kaputt')).toEqual([])
    expect(parseSchulnummern('{"a":1}')).toEqual([])
  })
})

describe('zielStatus', () => {
  it('benennt das Ziel nach der Schulnummer und erkennt vorhandene Schemata', () => {
    expect(zielStatus(['184883', '190860'], ['asdsplit', '190860'], 'asdsplit')).toEqual([
      { schulnummer: '184883', schema: '184883', vorhanden: false, sperre: null },
      { schulnummer: '190860', schema: '190860', vorhanden: true, sperre: null },
    ])
  })

  it('sperrt das Schema der gemeinsamen Datenbank', () => {
    expect(zielStatus(['184883'], [], '184883')[0].sperre).toMatch(/gemeinsamen Datenbank/)
  })
})

describe('pruefeEingaben', () => {
  const root = { benutzer: 'root', kennwort: 'geheim' }
  const db = { benutzer: 'svws_184883', kennwort: 'abcdefgh' }
  it('akzeptiert vollständige Angaben', () => {
    expect(pruefeEingaben({ root, dbBenutzer: db, dbWiederholung: 'abcdefgh', adminKennwort: 'adminadmin', adminWiederholung: 'adminadmin' })).toEqual([])
  })
  it('meldet fehlende und unpassende Angaben', () => {
    expect(pruefeEingaben({
      root: { benutzer: '', kennwort: '' }, dbBenutzer: { benutzer: 'root', kennwort: 'kurz' }, dbWiederholung: 'anders',
      adminKennwort: 'kurz', adminWiederholung: 'anders',
    })).toEqual([
      'Bitte den MariaDB-Root-Benutzer angeben.',
      'Bitte das Kennwort des MariaDB-Root-Benutzers angeben.',
      'Der Datenbank-Benutzer darf nicht „root“ heißen.',
      'Das Kennwort des Datenbank-Benutzers muss mindestens 8 Zeichen haben.',
      'Die beiden Kennwörter des Datenbank-Benutzers stimmen nicht überein.',
      'Das Admin-Kennwort muss mindestens 8 Zeichen haben.',
      'Die beiden Admin-Kennwörter stimmen nicht überein.',
    ])
    expect(pruefeEingaben({ root, dbBenutzer: { benutzer: 'a b', kennwort: 'abcdefgh' }, dbWiederholung: 'abcdefgh', adminKennwort: 'adminadmin', adminWiederholung: 'adminadmin' })).toHaveLength(1)
  })
})

describe('fehlertext', () => {
  const fehler = (status: number, data: unknown) =>
    new AxiosError('x', 'ERR', undefined, undefined, { status, data, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } })
  it('übersetzt Anmeldefehler je Schritt', () => {
    expect(fehlertext(fehler(401, ''), 'pruefen')).toMatch(/MariaDB-Root-Zugang/)
    expect(fehlertext(fehler(401, ''), 'loeschen')).toMatch(/MariaDB-Root-Zugang/)
    expect(fehlertext(fehler(403, ''), 'init')).toMatch(/Admin ohne Kennwort an der neuen Datenbank wurde abgelehnt/)
    expect(fehlertext(fehler(401, ''), 'anmeldung')).toMatch(/neuen Admin-Kennwort/)
  })
  it('zeigt die Servermeldung', () => {
    expect(fehlertext(fehler(400, 'Keine Schule mit der Schulnummer'), 'anlegen')).toBe('Der Server meldet HTTP 400: Keine Schule mit der Schulnummer')
  })
})

describe('pruefeZugaengeAmServer', () => {
  /** Minimaler Client: Antworten je Pfad */
  function client(antworten: Record<string, boolean>): AxiosInstance {
    const antwort = (url: string) => Promise.resolve({ data: antworten[url] })
    return { get: antwort, post: antwort } as unknown as AxiosInstance
  }
  const root = { benutzer: 'root', kennwort: 'x' }
  const db = { benutzer: 'svws_1', kennwort: 'abcdefgh' }

  it('lehnt fehlende Root-Rechte ab', async () => {
    await expect(pruefeZugaengeAmServer(client({ '/api/schema/root/user/checkrootprivs': false }), root, db)).rejects.toThrow(/keine Root-Rechte/)
  })
  it('meldet ein falsches Kennwort eines vorhandenen Datenbank-Benutzers', async () => {
    await expect(pruefeZugaengeAmServer(client({
      '/api/schema/root/user/checkrootprivs': true, '/api/schema/root/user/svws_1/exists': true, '/api/schema/root/user/checkpwd': false,
    }), root, db)).rejects.toThrow(/gibt es bereits, das eingegebene Kennwort passt aber nicht/)
  })
  it('akzeptiert vorhandene Benutzer mit richtigem Kennwort und neue Benutzer', async () => {
    expect((await pruefeZugaengeAmServer(client({
      '/api/schema/root/user/checkrootprivs': true, '/api/schema/root/user/svws_1/exists': true, '/api/schema/root/user/checkpwd': true,
    }), root, db)).dbBenutzerVorhanden).toBe(true)
    expect((await pruefeZugaengeAmServer(client({
      '/api/schema/root/user/checkrootprivs': true, '/api/schema/root/user/svws_1/exists': false,
    }), root, db)).dbBenutzerVorhanden).toBe(false)
  })
})

describe('legeStatistikDatenbankAn', () => {
  const eingaben = { root: { benutzer: 'root', kennwort: 'r' }, dbBenutzer: { benutzer: 'svws_1', kennwort: 'abcdefgh' }, adminKennwort: 'geheim123' }

  const neuesZiel = { schulnummer: '184883', schema: '184883', vorhanden: false, sperre: null }
  const vorhandenesZiel = { ...neuesZiel, vorhanden: true }

  /** Server-Attrappe, die alle Aufrufe mitschreibt */
  function server(aufrufe: string[]) {
    zugang.fabrik = (benutzer, kennwort) => {
      const antwort = (methode: string) => (pfad: string) => {
        aufrufe.push(`${methode} ${pfad} als ${benutzer}${kennwort ? '' : ' (ohne Kennwort)'}`)
        if (pfad.endsWith('/exists')) return Promise.resolve({ data: false })
        if (pfad.endsWith('/checkrootprivs')) return Promise.resolve({ data: true })
        if (pfad.endsWith('/benutzer')) return Promise.resolve({ data: [{ id: 1, name: 'Admin' }] })
        if (pfad.endsWith('/stammdaten')) return Promise.resolve({ data: { schulNr: 184883, bezeichnung1: 'Laborschule' } })
        return Promise.resolve({ data: null })
      }
      return { get: antwort('GET'), post: antwort('POST') } as unknown as AxiosInstance
    }
  }
  const ohnePruefung = (aufrufe: string[]) => aufrufe.filter(a => !a.includes('checkrootprivs') && !a.includes('exists'))
  const nachDemAnlegen = [
    'POST /api/schema/root/create/184883 als root',
    'POST /db/184883/schule/init/184883 als Admin (ohne Kennwort)',
    'GET /db/184883/benutzer als Admin (ohne Kennwort)',
    'POST /db/184883/benutzer/1/password als Admin (ohne Kennwort)',
    'GET /db/184883/schule/stammdaten als Admin',
  ]

  it('läuft in einem Durchgang: prüfen, anlegen, initialisieren, Kennwort setzen, Anmeldung prüfen', async () => {
    const aufrufe: string[] = []
    server(aufrufe)
    const status: string[] = []
    const ok = await legeStatistikDatenbankAn('https://x', neuesZiel, eingaben, (i, s) => { if (s !== 'laeuft') status[i] = s })
    expect(ok).toBe(true)
    expect(status).toEqual(['ok', 'ok', 'ok', 'ok', 'ok'])
    expect(ohnePruefung(aufrufe)).toEqual(nachDemAnlegen)
  })

  it('löscht ein vorhandenes Schema nur beim Ersetzen, und erst nach der Prüfung', async () => {
    const aufrufe: string[] = []
    server(aufrufe)
    expect(await legeStatistikDatenbankAn('https://x', vorhandenesZiel, eingaben, () => {}, { ersetzen: true })).toBe(true)
    expect(aufrufe[0]).toMatch(/checkrootprivs/)
    expect(ohnePruefung(aufrufe)).toEqual(['POST /api/schema/root/destroy/184883 als root', ...nachDemAnlegen])
  })

  it('fasst die gemeinsame Datenbank nie an', async () => {
    const gesperrt = { ...vorhandenesZiel, sperre: 'gemeinsame Datenbank' }
    await expect(legeStatistikDatenbankAn('https://x', gesperrt, eingaben, () => {}, { ersetzen: true })).rejects.toThrow(/gemeinsame Datenbank/)
    await expect(sichereStatistikDatenbank('https://x', gesperrt, eingaben.root)).rejects.toThrow(/gemeinsame Datenbank/)
    await expect(legeStatistikDatenbankAn('https://x', { ...vorhandenesZiel, schema: 'asdsplit' }, eingaben, () => {}, { ersetzen: true }))
      .rejects.toThrow(/kein Zielschema/)
  })

  it('lehnt vorhandene Schemata ab', async () => {
    await expect(legeStatistikDatenbankAn('https://x', { schulnummer: '184883', schema: '184883', vorhanden: true, sperre: null }, eingaben, () => {}))
      .rejects.toThrow(/bereits vorhanden/)
  })
})
