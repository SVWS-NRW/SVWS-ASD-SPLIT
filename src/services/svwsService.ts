import { getApiClient } from './apiClient'
import type { Schulstammdaten } from '@/models/Schule'
import type {
  KlasseRoh, KursRoh, LehrerRoh, LeistungRoh, PersonalabschnittRoh, SchulkatalogEintrag, VermerkartRoh,
} from './zuordnung'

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
      idVorigerAbschnitt: a.idVorigerAbschnitt ?? null,
    })),
  }
}

// ── Stammschul-Zuordnung (ADR 0019) ──────────────────────────────────────────

export async function loadVermerkarten(): Promise<VermerkartRoh[]> {
  const { data } = await getApiClient().get('/schule/vermerkarten')
  return (data as any[]).map(v => ({ id: v.id, bezeichnung: v.bezeichnung ?? null }))
}

/** IDs der Schüler mit einem Vermerk der angegebenen Vermerkart */
export async function loadSchuelerMitVermerkart(idVermerkart: number): Promise<number[]> {
  const { data } = await getApiClient().get(`/schueler/vermerke/vermerkart/${idVermerkart}`)
  return ((data ?? []) as any[]).map(v => v.idSchueler)
}

export async function loadSchulkatalog(): Promise<SchulkatalogEintrag[]> {
  const { data } = await getApiClient().get('/schule/schulen')
  return (data as any[]).map(e => ({
    schulnummer: e.schulnummerStatistik ?? '',
    kuerzel: e.kuerzel ?? null,
    kurzbezeichnung: e.kurzbezeichnung ?? null,
  }))
}

export async function loadJahrgaenge(): Promise<Map<number, string>> {
  const { data } = await getApiClient().get('/jahrgaenge')
  return new Map((data as any[]).map(j => [j.id, j.kuerzel ?? '']))
}

export async function loadFaecher(): Promise<Map<number, string>> {
  const { data } = await getApiClient().get('/faecher')
  return new Map((data as any[]).map(f => [f.id, f.kuerzel ?? '']))
}

export async function loadKlassenMitSchuelern(idAbschnitt: number, jahrgaenge: Map<number, string>): Promise<(KlasseRoh & { idJahrgang: number | null })[]> {
  const { data } = await getApiClient().get(`/klassen/details/abschnitt/${idAbschnitt}`)
  return (data as any[]).map(k => ({
    id: k.id,
    kuerzel: k.kuerzel ?? '',
    idJahrgang: k.idJahrgang ?? null,
    jahrgang: jahrgaenge.get(k.idJahrgang) ?? '',
    schueler: ((k.schueler ?? []) as any[]).map(s => ({
      id: s.id, nachname: s.nachname ?? '', vorname: s.vorname ?? '', status: s.status != null ? Number(s.status) : null,
    })),
  }))
}

export async function loadKurse(idAbschnitt: number): Promise<KursRoh[]> {
  const { data } = await getApiClient().get(`/kurse/abschnitt/${idAbschnitt}`)
  return (data as any[]).map(k => ({
    id: k.id,
    kuerzel: k.kuerzel ?? '',
    idFach: k.idFach ?? null,
    idLehrer: k.idLehrer ?? null,
    wochenstunden: k.wochenstunden ?? 0,
    wochenstundenLehrer: k.wochenstundenLehrer ?? null,
    schueler: ((k.schueler ?? []) as any[]).map(s => s.id),
  }))
}

/** Leistungsdaten des Schülers im Abschnitt (alle Lernabschnitte des Abschnitts, z. B. bei Klassenwechsel) */
export async function loadLeistungen(idSchueler: number, idAbschnitt: number): Promise<LeistungRoh[]> {
  const { data } = await getApiClient().get(`/schueler/lernabschnittsdaten/${idSchueler}/${idAbschnitt}`)
  return ((data ?? []) as any[]).flatMap(la => ((la.leistungsdaten ?? []) as any[]).map(l => ({
    fachID: l.fachID,
    kursID: l.kursID ?? null,
    lehrerID: l.lehrerID ?? null,
    wochenstunden: l.wochenstunden ?? null,
  })))
}

export async function loadLehrer(): Promise<LehrerRoh[]> {
  const { data } = await getApiClient().get('/lehrer')
  return (data as any[])
    .filter(l => l.istAktiv !== false)
    .map(l => ({ id: l.id, kuerzel: l.kuerzel ?? '', nachname: l.nachname ?? '', vorname: l.vorname ?? '' }))
}

export async function loadPersonalabschnitt(idLehrer: number, idAbschnitt: number): Promise<PersonalabschnittRoh | null> {
  const { data } = await getApiClient().get(`/lehrer/${idLehrer}/personaldaten`)
  const a = ((data?.abschnittsdaten ?? []) as any[]).find(x => x.idSchuljahresabschnitt === idAbschnitt)
  if (!a) return null
  return {
    stammschulnummer: a.stammschulnummer ?? null,
    idEinsatzstatus: a.idEinsatzstatus ?? null,
    pflichtstundensoll: a.pflichtstundensoll ?? null,
    idBeschaeftigungsart: a.idBeschaeftigungsart ?? null,
  }
}
