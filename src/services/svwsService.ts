import { getApiClient } from './apiClient'
import type { Schulstammdaten } from '@/models/Schule'

export async function loadSchulstammdaten(): Promise<Schulstammdaten> {
  const { data } = await getApiClient().get('/schule/stammdaten')
  return mapSchulstammdaten(data)
}

export function mapSchulstammdaten(data: any): Schulstammdaten {
  const bezeichnung = [data.bezeichnung1, data.bezeichnung2, data.bezeichnung3]
    .filter((b: unknown) => typeof b === 'string' && b.trim() !== '')
    .join(' ')
  return {
    schulNr: data.schulNr,
    schulform: data.schulform ?? '',
    bezeichnung,
    idSchuljahresabschnitt: data.idSchuljahresabschnitt,
    abschnitte: (data.abschnitte ?? []).map((a: any) => ({
      id: a.id,
      schuljahr: a.schuljahr,
      abschnitt: a.abschnitt,
    })),
  }
}
