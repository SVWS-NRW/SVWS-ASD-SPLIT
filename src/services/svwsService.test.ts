import { describe, expect, it } from 'vitest'
import { mapSchulstammdaten } from './svwsService'

describe('mapSchulstammdaten', () => {
  it('übernimmt Schulnummer, Schulform und Abschnitte', () => {
    const result = mapSchulstammdaten({
      schulNr: 123456,
      schulform: 'GE',
      bezeichnung1: 'Gesamtschule',
      bezeichnung2: 'Musterstadt',
      bezeichnung3: null,
      idSchuljahresabschnitt: 7,
      abschnitte: [{ id: 7, schuljahr: 2026, abschnitt: 1, idVorigerAbschnitt: 6, extra: 'x' }],
    })
    expect(result).toEqual({
      schulNr: 123456,
      schulform: 'GE',
      bezeichnung: 'Gesamtschule Musterstadt',
      idSchuljahresabschnitt: 7,
      abschnitte: [{ id: 7, schuljahr: 2026, abschnitt: 1, idVorigerAbschnitt: 6 }],
    })
  })

  it('kommt ohne Abschnitte und Bezeichnung aus', () => {
    const result = mapSchulstammdaten({ schulNr: 1, idSchuljahresabschnitt: 1 })
    expect(result.bezeichnung).toBe('')
    expect(result.schulform).toBe('')
    expect(result.abschnitte).toEqual([])
  })
})
