import { describe, expect, it } from 'vitest'
import { felder, katalogAbgleich, planeLehrer, planeSchueler, type KlasseQuelle, type LehrerQuelle } from './uebertragungPlan'

const klasse = (id: number, schueler: [number, number][], klassenLeitungen: number[] = []): KlasseQuelle => ({
  id, kuerzel: `K${id}`, idJahrgang: 1, jahrgang: '01', klassenLeitungen, roh: {},
  schueler: schueler.map(([sid, status]) => ({ id: sid, nachname: `N${sid}`, vorname: 'V', status })),
})

const lehrer = (id: number, stammschulnummer: string, idEinsatzstatus = 3): LehrerQuelle => ({
  id, kuerzel: `L${id}`, stammdaten: {}, unterrichtsfaecher: [],
  personaldaten: { abschnittsdaten: [{ idSchuljahresabschnitt: 1, stammschulnummer, idEinsatzstatus }] },
})

const A = '184883'
const B = '190860'
const vermerke = new Map([[1, new Set([A])], [2, new Set([B])], [3, new Set([A, B])], [5, new Set([A])], [6, new Set([A])]])

describe('planeSchueler', () => {
  const plan = planeSchueler(A,
    [klasse(10, [[1, 2], [2, 2], [3, 2], [4, 2]]), klasse(11, [[2, 2]])],
    [klasse(20, [[5, 8]]), klasse(21, [[6, 2]])],
    vermerke)

  it('nimmt nur eindeutig zugeordnete Schüler der Schulnummer, im Vorabschnitt nur Abgänger', () => {
    expect(plan.schueler.map(s => [s.id, s.abschnitt])).toEqual([[1, 'aktuell'], [5, 'vorabschnitt']])
  })
  it('listet offene und mehrdeutige Schüler als ausgelassen', () => {
    expect(plan.ausgelassen.map(s => s.id)).toEqual([3, 4])
  })
  it('überträgt nur Klassen mit Schülern der Schulnummer', () => {
    expect(plan.klassen.map(k => [k.quelle.id, k.abschnitt])).toEqual([[20, 'vorabschnitt'], [10, 'aktuell']])
  })
})

describe('planeLehrer', () => {
  it('nimmt Stammschule, Einsatzstatus A und gebrauchte Lehrkräfte', () => {
    const plan = planeLehrer(A, [lehrer(1, A), lehrer(2, B, 1), lehrer(3, B), lehrer(4, B)], new Set([3]), 1)
    expect(plan.map(p => [p.quelle.id, p.istStammschule])).toEqual([[1, true], [2, false], [3, false]])
  })
})

describe('Hilfen', () => {
  it('reicht nur benannte, nicht leere Felder weiter', () => {
    expect(felder({ a: 0, b: false, c: null, d: '', e: 'x', f: 1 }, ['a', 'b', 'c', 'd', 'e'])).toEqual({ a: 0, b: false, e: 'x' })
  })
  it('gleicht Katalog-IDs über den fachlichen Schlüssel ab', () => {
    const { ids, fehlend } = katalogAbgleich([{ id: 1, k: 'D' }, { id: 2, k: 'NW' }], [{ id: 7, k: 'D' }], e => e.k)
    expect([...ids]).toEqual([[1, 7]])
    expect(fehlend).toEqual([{ id: 2, k: 'NW' }])
  })
})
