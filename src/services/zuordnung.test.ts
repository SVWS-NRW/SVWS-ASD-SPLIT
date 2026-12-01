import { describe, expect, it } from 'vitest'
import {
  abordnungsMatrix, istGemischt, jahrgangsMatrix, lehrerHinweise, lehrerZeilen, schuelerZeilen,
  stammschulenAusVermerkarten, stundenAnteile, unterrichtseinheiten, zaehlSchluessel, zuordnungsStatus,
  type KlasseRoh,
} from './zuordnung'
import { OHNE_ZUORDNUNG } from '@/models/Zuordnung'

const P = '190860'
const G = '184883'

describe('stammschulenAusVermerkarten', () => {
  it('nimmt nur 6-stellige Bezeichnungen, sortiert und ergänzt den Katalog', () => {
    const result = stammschulenAusVermerkarten(
      [{ id: 11, bezeichnung: P }, { id: 1, bezeichnung: 'Bemerkungen' }, { id: 10, bezeichnung: ` ${G} ` }, { id: 3, bezeichnung: '12345' }],
      [{ schulnummer: G, kuerzel: 'LSB-GE', kurzbezeichnung: 'Bielefeld, GE' }],
    )
    expect(result).toEqual([
      { schulnummer: G, idVermerkart: 10, kuerzel: 'LSB-GE', bezeichnung: 'Bielefeld, GE', farbe: 1 },
      { schulnummer: P, idVermerkart: 11, kuerzel: null, bezeichnung: null, farbe: 2 },
    ])
  })
})

describe('Schüler', () => {
  const klassen: KlasseRoh[] = [
    { id: 1, kuerzel: '04a', jahrgang: '04', schueler: [
      { id: 1, nachname: 'B', vorname: 'X', status: 2 },
      { id: 2, nachname: 'A', vorname: 'Y', status: 2 },
      { id: 3, nachname: 'C', vorname: 'Z', status: 2 },
    ] },
    { id: 2, kuerzel: '05a', jahrgang: '05', schueler: [
      { id: 4, nachname: 'D', vorname: 'W', status: 8 },
      { id: 5, nachname: 'E', vorname: 'V', status: 2 },
    ] },
  ]
  const vermerke = new Map([[1, new Set([P])], [3, new Set([P, G])], [4, new Set([G])], [5, new Set([G])]])

  it('bestimmt den Zuordnungsstatus', () => {
    expect(zuordnungsStatus([])).toBe('offen')
    expect(zuordnungsStatus([P])).toBe('zugeordnet')
    expect(zuordnungsStatus([G, P])).toBe('mehrdeutig')
  })

  it('erzeugt sortierte Zeilen mit Zuordnung', () => {
    const z = schuelerZeilen(klassen, 'aktuell', vermerke)
    expect(z.map(s => [s.id, s.zuordnung])).toEqual([[2, 'offen'], [1, 'zugeordnet'], [3, 'mehrdeutig'], [4, 'zugeordnet'], [5, 'zugeordnet']])
    expect(zaehlSchluessel(z[1])).toBe(P)
    expect(zaehlSchluessel(z[2])).toBe(OHNE_ZUORDNUNG)
  })

  it('nimmt im Vorabschnitt nur Abschluss- und Abgangsschüler', () => {
    expect(schuelerZeilen(klassen, 'vorabschnitt', vermerke).map(s => s.id)).toEqual([4])
  })

  it('zählt je Jahrgang', () => {
    const m = jahrgangsMatrix(schuelerZeilen(klassen, 'aktuell', vermerke))
    expect(m).toEqual([
      { bezeichnung: '04', werte: { offen: 1, [P]: 1, mehrdeutig: 1 }, summe: 3 },
      { bezeichnung: '05', werte: { [G]: 2 }, summe: 2 },
    ])
  })
})

describe('Unterricht und Lehrkräfte', () => {
  const faecher = new Map([[1, 'D'], [5, 'SP']])
  const zuordnung = new Map([[1, P], [2, P], [3, G], [4, G], [5, OHNE_ZUORDNUNG]])
  const einheiten = unterrichtseinheiten(
    [
      { klasse: '04a', idKlasse: 10, idSchueler: 1, leistungen: [{ fachID: 1, kursID: null, lehrerID: 100, wochenstunden: 6 }, { fachID: 5, kursID: 7, lehrerID: 200, wochenstunden: 3 }] },
      { klasse: '04a', idKlasse: 10, idSchueler: 2, leistungen: [{ fachID: 1, kursID: null, lehrerID: 100, wochenstunden: 6 }] },
    ],
    [{ id: 7, kuerzel: 'SP-45a1', idFach: 5, idLehrer: 200, wochenstunden: 3, wochenstundenLehrer: null, schueler: [1, 3, 4, 5] }],
    faecher,
    zuordnung,
  )

  it('bildet Klassen- und Kurseinheiten ohne Kurs-Leistungen doppelt zu zählen', () => {
    expect(einheiten.map(e => [e.bezeichnung, e.schueler.length, e.wochenstunden])).toEqual([['04a D', 2, 6], ['SP-45a1', 4, 3]])
    expect(einheiten[1].schuelerJeSchulnummer).toEqual({ [P]: 1, [G]: 2, [OHNE_ZUORDNUNG]: 1 })
    expect(istGemischt(einheiten[0])).toBe(false)
    expect(istGemischt(einheiten[1])).toBe(true)
  })

  it('verteilt Stunden anteilig nach Schülerzahl', () => {
    expect(stundenAnteile(3, { [P]: 1, [G]: 2 })).toEqual({ [P]: 1, [G]: 2 })
    expect(stundenAnteile(3, {})).toEqual({})
  })

  it('erkennt Teilabordnungen und Hinweise', () => {
    const zeilen = lehrerZeilen(
      [{ id: 100, kuerzel: 'AAA', nachname: 'A', vorname: 'a' }, { id: 200, kuerzel: 'BBB', nachname: 'B', vorname: 'b' }, { id: 300, kuerzel: 'CCC', nachname: 'C', vorname: 'c' }],
      new Map([
        [100, { stammschulnummer: P, idEinsatzstatus: 3, pflichtstundensoll: 28, idBeschaeftigungsart: 1 }],
        [200, { stammschulnummer: P, idEinsatzstatus: 3, pflichtstundensoll: 14, idBeschaeftigungsart: 2 }],
        [300, null],
      ]),
      einheiten,
      [G, P],
    )
    const [a, b, c] = zeilen
    expect(a.abordnungen).toEqual([])
    expect(a.hinweise).toEqual([])
    expect(a.istTeilzeit).toBe(false)
    expect(b.istTeilzeit).toBe(true)
    expect(b.stundenGesamt).toBe(3)
    expect(b.abordnungen).toEqual([{ schulnummer: G, stunden: 1.5 }])
    expect(b.hinweise).toEqual([
      'Einsatzstatus „nur hier tätig“, aber Unterricht an einer anderen Schulnummer',
      'Unterricht mit Schülern ohne eindeutige Stammschule',
    ])
    expect(c.hinweise).toEqual(['Stammschule fehlt'])

    const matrix = abordnungsMatrix(zeilen)
    expect(matrix.get(P)?.get(P)).toEqual({ stunden: 6.75, lehrkraefte: 2 })
    expect(matrix.get(P)?.get(G)).toEqual({ stunden: 1.5, lehrkraefte: 1 })
  })

  it('meldet Einsatzstatus A ohne Abordnung und fremde Stammschulen', () => {
    expect(lehrerHinweise(P, 'A', false, {}, [G, P])).toEqual(['Einsatzstatus „auch an anderen Schulen tätig“, aber kein Unterricht an einer anderen Schulnummer'])
    expect(lehrerHinweise('999999', null, false, {}, [G, P])).toEqual(['Stammschule 999999 gehört nicht zu den beteiligten Schulnummern'])
  })
})
