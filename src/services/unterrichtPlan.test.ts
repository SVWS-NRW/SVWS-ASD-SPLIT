import { describe, expect, it } from 'vitest'
import { einheiten, lehrerStunden, teilePflichtstunden, teileStunden, type Einheit, type SchuelerUnterricht } from './unterrichtPlan'

const A = '184883'
const B = '190860'
const einheit = (schluessel: string, stunden: number, schueler: Record<string, number>, kurs: object | null = {}): Einheit => ({
  schluessel: `aktuell:${schluessel}`, abschnitt: 'aktuell', bezeichnung: schluessel, kurs,
  einsaetze: [{ lehrerId: 7, stunden }], schuelerJeSchulnummer: schueler,
})
const teile = (e: Einheit[]) => [...teileStunden(e).values()]

describe('teileStunden', () => {
  it('gibt bei einer Stunde einer Datenbank 1 und der anderen 0', () => {
    expect(teile([einheit('a', 1, { [A]: 14, [B]: 12 })])).toEqual([{ [A]: 1, [B]: 0 }])
  })
  it('gleicht Reste je Lehrkraft aus und erhält die Summe', () => {
    const e = ['a', 'b', 'c', 'd'].map(k => einheit(k, 1, { [A]: 13, [B]: 13 }))
    expect(teile(e)).toEqual([{ [A]: 1, [B]: 0 }, { [A]: 0, [B]: 1 }, { [A]: 1, [B]: 0 }, { [A]: 0, [B]: 1 }])
  })
  it('teilt anteilig in ganzen Stunden', () => {
    expect(teile([einheit('a', 3, { [A]: 20, [B]: 10 })])).toEqual([{ [A]: 2, [B]: 1 }])
  })
  it('teilt Klassenunterricht nicht, sondern zählt ihn ganz in einer Datenbank', () => {
    expect(teile([einheit('a', 3, { [A]: 20, [B]: 10 }, null)])).toEqual([{ [A]: 3, [B]: 0 }])
  })
  it('lässt die Stunden einer reinen Einheit vollständig', () => {
    expect(teile([einheit('a', 4, { [B]: 25 })])).toEqual([{ [B]: 4 }])
  })
})

describe('einheiten und lehrerStunden', () => {
  const kurs = { id: 5, kuerzel: 'SP1', idLehrer: 7, wochenstunden: 2, wochenstundenLehrer: 2, weitereLehrer: [] }
  const s = (id: number, schulnummer: string): SchuelerUnterricht => ({
    id, schulnummer, abschnitt: 'aktuell',
    lernabschnitt: { klassenID: 1, leistungsdaten: [{ kursID: 5, fachID: 1, lehrerID: 7, wochenstunden: 2 }] },
  })
  it('fasst die Schüler eines Kurses zusammen und zählt die Lehrerstunden nur einmal', () => {
    const e = einheiten([s(1, A), s(2, B)], { aktuell: [kurs], vorabschnitt: [] }, () => '?')
    expect([...e.values()].map(x => x.schuelerJeSchulnummer)).toEqual([{ [A]: 1, [B]: 1 }])
    expect(lehrerStunden(e.values(), teileStunden(e.values())).get(7)).toEqual({ [A]: 1, [B]: 1 })
  })
})

describe('teilePflichtstunden', () => {
  it('gibt der anderen Schulnummer die dort erteilten Stunden und der Stammschule den Rest', () => {
    expect(teilePflichtstunden(28, A, { [A]: 20, [B]: 5 })).toEqual({ [A]: 23, [B]: 5 })
  })
  it('vergibt nie mehr als das Soll', () => {
    expect(teilePflichtstunden(4, A, { [B]: 6 })).toEqual({ [A]: 0, [B]: 4 })
  })
})
