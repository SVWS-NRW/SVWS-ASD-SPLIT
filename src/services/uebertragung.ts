// Übertragung der Daten einer Schulnummer in ihre Statistik-Datenbank (ADR 0021).
// Die gemeinsame Datenbank wird nur gelesen. Geschrieben wird strikt nacheinander: parallele Anlagen
// führen auf dem Server zu Kollisionen bei der ID-Vergabe.
import { isAxiosError, type AxiosInstance } from 'axios'
import {
  abschnittsdaten, felder, katalogAbgleich, planeLehrer, planeSchueler,
  type KlasseQuelle, type LehrerQuelle, type Satz, type SchuelerPlan,
} from './uebertragungPlan'
import {
  einheiten as bildeEinheiten, einheitSchluessel, istGemischt, lehrerStunden, teilePflichtstunden, teileStunden,
  type Aufteilung, type Einheit, type SchuelerUnterricht,
} from './unterrichtPlan'
import { schuelerZeilen } from './zuordnung'
import { parallel } from '@/utils/parallel'
import type { AbschnittArt } from '@/models/Zuordnung'

/** Zugriff auf ein Schema; Pfade relativ zu `/db/{schema}` */
export interface Api {
  get<T = any>(pfad: string): Promise<T>
  post<T = any>(pfad: string, body?: unknown): Promise<T>
  patch<T = any>(pfad: string, body: unknown): Promise<T>
}

export function axiosApi(client: AxiosInstance, praefix = ''): Api {
  return {
    get: async pfad => (await client.get(praefix + pfad)).data,
    post: async (pfad, body) => (await client.post(praefix + pfad, body)).data,
    patch: async (pfad, body) => (await client.patch(praefix + pfad, body)).data,
  }
}

export interface Protokolleintrag { art: 'info' | 'warnung' | 'fehler'; bereich: string; text: string }
export interface Fortschritt { schritt: string; fertig: number; gesamt: number }

export interface Quelldaten {
  schulstammdaten: Satz
  idAktuell: number
  idVorab: number | null
  klassenAktuell: KlasseQuelle[]
  klassenVorab: KlasseQuelle[]
  vermerke: Map<number, Set<string>>
  lehrer: LehrerQuelle[]
  kurse: Record<AbschnittArt, Satz[]>
  faecher: Satz[]
  /** Lernabschnitt mit Leistungsdaten je `abschnitt:idSchueler` */
  lernabschnitte: Map<string, Satz>
}

const LESEN_GLEICHZEITIG = 8

async function ladeKlassen(quelle: Api, idAbschnitt: number, jahrgaenge: Map<number, string>): Promise<KlasseQuelle[]> {
  const liste = await quelle.get<Satz[]>(`/klassen/details/abschnitt/${idAbschnitt}`)
  return liste.map(k => ({
    id: k.id,
    kuerzel: k.kuerzel ?? '',
    idJahrgang: k.idJahrgang ?? null,
    jahrgang: jahrgaenge.get(k.idJahrgang) ?? '',
    klassenLeitungen: k.klassenLeitungen ?? [],
    schueler: ((k.schueler ?? []) as Satz[]).map(s => ({
      id: s.id, nachname: s.nachname ?? '', vorname: s.vorname ?? '', status: s.status != null ? Number(s.status) : null,
    })),
    roh: k,
  }))
}

/** Liest alles, was für die Planung aller Ziele nötig ist (nur GET) */
export async function ladeQuelldaten(
  quelle: Api,
  schulnummern: string[],
  idAktuell: number,
  idVorab: number | null,
  onFortschritt: (f: Fortschritt) => void = () => {},
): Promise<Quelldaten> {
  const [schulstammdaten, jahrgangsListe, vermerkarten, lehrerListe] = await Promise.all([
    quelle.get<Satz>('/schule/stammdaten'),
    quelle.get<Satz[]>('/jahrgaenge'),
    quelle.get<Satz[]>('/schule/vermerkarten'),
    quelle.get<Satz[]>('/lehrer'),
  ])
  const jahrgaenge = new Map<number, string>(jahrgangsListe.map(j => [j.id, j.kuerzel ?? '']))

  const vermerke = new Map<number, Set<string>>()
  for (const art of vermerkarten) {
    const sn = String(art.bezeichnung ?? '').trim()
    if (!schulnummern.includes(sn)) continue
    for (const v of (await quelle.get<Satz[]>(`/schueler/vermerke/vermerkart/${art.id}`)) ?? []) {
      vermerke.set(v.idSchueler, (vermerke.get(v.idSchueler) ?? new Set()).add(sn))
    }
  }

  const lehrer = await parallel(lehrerListe.filter(l => l.istAktiv !== false), LESEN_GLEICHZEITIG, async l => ({
    id: l.id as number,
    kuerzel: String(l.kuerzel ?? ''),
    stammdaten: await quelle.get<Satz>(`/lehrer/${l.id}/stammdaten`),
    personaldaten: await quelle.get<Satz>(`/lehrer/${l.id}/personaldaten`),
    unterrichtsfaecher: (await quelle.get<Satz[]>(`/lehrer/${l.id}/personaldaten/unterrichtsfach`)) ?? [],
  }))

  const klassenAktuell = await ladeKlassen(quelle, idAktuell, jahrgaenge)
  const klassenVorab = idVorab != null ? await ladeKlassen(quelle, idVorab, jahrgaenge) : []
  const kurse = {
    aktuell: await quelle.get<Satz[]>(`/kurse/abschnitt/${idAktuell}`),
    vorabschnitt: idVorab != null ? await quelle.get<Satz[]>(`/kurse/abschnitt/${idVorab}`) : [],
  }

  // Lernabschnitte aller Schüler: die Stundenaufteilung braucht die Schüler aller Schulnummern
  const zeilen = [...schuelerZeilen(klassenAktuell, 'aktuell', vermerke), ...schuelerZeilen(klassenVorab, 'vorabschnitt', vermerke)]
  const gelesen = await parallel(zeilen, LESEN_GLEICHZEITIG, async z => {
    const liste = await quelle.get<Satz[]>(`/schueler/lernabschnittsdaten/${z.id}/${z.abschnitt === 'aktuell' ? idAktuell : idVorab}`)
    return [`${z.abschnitt}:${z.id}`, liste.find(a => !a.wechselNr) ?? liste[0]] as const
  }, fertig => onFortschritt({ schritt: 'Unterricht lesen', fertig, gesamt: zeilen.length }))

  return {
    schulstammdaten,
    idAktuell,
    idVorab,
    klassenAktuell,
    klassenVorab,
    vermerke,
    lehrer,
    kurse,
    faecher: await quelle.get<Satz[]>('/faecher'),
    lernabschnitte: new Map(gelesen.filter(([, la]) => la)),
  }
}

export interface Plan extends SchuelerPlan {
  schulnummer: string
  lehrer: ReturnType<typeof planeLehrer>
  /** Unterrichtseinheiten mit Schülern dieses Ziels */
  einheiten: Einheit[]
  aufteilung: Aufteilung
  /** im aktuellen Abschnitt erteilte Stunden je Lehrkraft und Schulnummer */
  stunden: Map<number, Record<string, number>>
  anzahlLeistungen: number
  /** Gründe, aus denen nicht übertragen werden darf */
  sperren: string[]
  warnungen: string[]
}

/** Umfang für ein Ziel und Vorbedingungen (ADR 0007, Ebene 2). Das Ziel muss frisch angelegt sein. */
export async function planeUebertragung(daten: Quelldaten, ziel: Api, schulnummer: string): Promise<Plan> {
  const schueler = planeSchueler(schulnummer, daten.klassenAktuell, daten.klassenVorab, daten.vermerke)
  // Unterricht und Stundenaufteilung über alle eindeutig zugeordneten Schüler aller Schulnummern
  const unterricht: SchuelerUnterricht[] = [
    ...schuelerZeilen(daten.klassenAktuell, 'aktuell', daten.vermerke),
    ...schuelerZeilen(daten.klassenVorab, 'vorabschnitt', daten.vermerke),
  ].flatMap(z => {
    const lernabschnitt = daten.lernabschnitte.get(`${z.abschnitt}:${z.id}`)
    return z.zuordnung === 'zugeordnet' && lernabschnitt ? [{ id: z.id, abschnitt: z.abschnitt, schulnummer: z.schulnummern[0], lernabschnitt }] : []
  })
  const fach = new Map(daten.faecher.map(x => [x.id, x.kuerzel]))
  const klassenName = new Map([...daten.klassenAktuell, ...daten.klassenVorab].map(k => [k.id, k.kuerzel]))
  const alle = bildeEinheiten(unterricht, daten.kurse, (l, idKlasse) => `${klassenName.get(idKlasse)} ${fach.get(l.fachID)}`)
  const aufteilung = teileStunden(alle.values())
  const einheiten = [...alle.values()].filter(e => e.schuelerJeSchulnummer[schulnummer])
  const anzahlLeistungen = unterricht.filter(u => u.schulnummer === schulnummer)
    .reduce((n, u) => n + (u.lernabschnitt.leistungsdaten?.length ?? 0), 0)

  const benoetigt = new Set([
    ...schueler.klassen.flatMap(k => k.quelle.klassenLeitungen),
    ...einheiten.flatMap(e => e.einsaetze.map(x => x.lehrerId)).filter((id): id is number => id != null),
    // Die Schulleitung gehört in jede Statistik-Datenbank
    ...daten.lehrer.filter(l => l.stammdaten.leitungsfunktionen?.length).map(l => l.id),
  ])
  const lehrer = planeLehrer(schulnummer, daten.lehrer, benoetigt, daten.idAktuell)
  const sperren: string[] = []
  const warnungen: string[] = []

  const stamm = await ziel.get<Satz>('/schule/stammdaten')
  if (String(stamm.schulNr) !== schulnummer) sperren.push(`Das Ziel meldet Schulnummer ${stamm.schulNr}.`)
  const [zielLehrer, zielKlassen] = await Promise.all([
    ziel.get<Satz[]>('/lehrer'),
    ziel.get<Satz[]>(`/klassen/details/abschnitt/${stamm.idSchuljahresabschnitt}`),
  ])
  if (zielLehrer.length > 0 || zielKlassen.length > 0) {
    sperren.push('Die Statistik-Datenbank enthält bereits Daten. Bitte erst „Neu anlegen“.')
  }
  const abschnitt = (s: Satz) => (s.abschnitte ?? []) as Satz[]
  const aktuellQuelle = abschnitt(daten.schulstammdaten).find(a => a.id === daten.idAktuell)
  const aktuellZiel = abschnitt(stamm).find(a => a.id === stamm.idSchuljahresabschnitt)
  if (!aktuellQuelle || !aktuellZiel || aktuellQuelle.schuljahr !== aktuellZiel.schuljahr || aktuellQuelle.abschnitt !== aktuellZiel.abschnitt) {
    sperren.push('Der aktuelle Schuljahresabschnitt der Statistik-Datenbank weicht von dem der gemeinsamen Datenbank ab.')
  }
  if (aktuellQuelle && aktuellQuelle.abschnitt !== 1) warnungen.push('Der aktuelle Abschnitt ist kein 1. Halbjahr.')
  if (daten.idVorab == null) warnungen.push('Kein Vorabschnitt: Abgänger und Abschlussschüler können nicht gemeldet werden.')
  if (schueler.schueler.length === 0) sperren.push('Dieser Schulnummer ist kein Schüler zugeordnet.')

  return { ...schueler, schulnummer, lehrer, einheiten, aufteilung, stunden: lehrerStunden(alle.values(), aufteilung), anzahlLeistungen, sperren, warnungen }
}

// ── Felder (ADR 0021) ────────────────────────────────────────────────────────

const SCHUELER_NEU = ['nachname', 'vorname', 'alleVornamen', 'geschlecht', 'geburtsdatum', 'status', 'anmeldedatum', 'aufnahmedatum'] as const
const SCHUELER_STAMM = [
  ...SCHUELER_NEU, 'geburtsort', 'geburtsname', 'strassenname', 'hausnummer', 'hausnummerZusatz', 'idStaatsangehoerigkeit',
  'idStaatsangehoerigkeit2', 'druckeKonfessionAufZeugnisse', 'religionabmeldung', 'religionanmeldung', 'hatMigrationshintergrund',
  'zuzugsjahr', 'idGeburtsland', 'idVerkehrspracheFamilie', 'idGeburtslandVater', 'idGeburtslandMutter', 'externeSchulNr',
  'istVolljaehrig', 'istSchulpflichtErfuellt', 'istBerufsschulpflichtErfuellt', 'hatMasernimpfnachweis', 'istJva',
  'beginnBildungsgang', 'dauerBildungsgang',
] as const
const LERNABSCHNITT = [
  'datumAnfang', 'datumEnde', 'datumKonferenz', 'datumZeugnis', 'istGewertet', 'istWiederholung', 'pruefungsOrdnung',
  'idSchulgliederung', 'idEpJahre', 'idOrganisationsform', 'idKlassenart', 'idBetreuung', 'fehlstundenGesamt',
  'fehlstundenUnentschuldigt', 'hatSchwerbehinderungsNachweis', 'hatAOSF', 'hatAutismus', 'hatZieldifferentenUnterricht',
  'bilingualerZweig', 'istFachpraktischerAnteilAusreichend',
] as const
const SCHULBESUCH = [
  'idHerkunftSchulformVorherigeSchule', 'idHerkunftSonstigeVorherigeSchule', 'entlassdatumVorherigeSchule',
  'kuerzelEntlassjahrgangVorherigeSchule', 'idHerkunftsartVersetzungVorherigeSchule', 'bemerkungVorherigeSchule',
  'schluesselAbschlussartAllgemeinbildendVorherigeSchule', 'berufsabschlussVorhandenVorherigeSchule', 'idSchulgliederungVorherigeSchule',
  'schluesselCoreTypeFachklasseVorherigeSchule', 'idHochschulabschluss', 'entlassdatumDieseSchule',
  'schluesselAbschlussartAllgemeinbildendDieseSchule', 'schluesselAbschlussartBerufsbildendDieseSchule', 'wechseldatumAufnehmendeSchule',
  'wechselBestaetigtAufnehmendeSchule', 'einschulungsjahrGrundschule', 'idEinschulungsartGrundschule', 'idEingangsphaseGrundschule',
  'idUebergangsempfehlungGrundschule', 'wechseljahrSekI', 'kuerzelErsteSchulformSek1', 'wechseljahrSekII', 'idDauerKindergartenbesuch',
  'verpflichtungSprachfoerderkurs', 'teilnahmeSprachfoerderkurs',
] as const
const SPRACHBELEGUNG = [
  'sprache', 'istNachweis', 'reihenfolge', 'belegungVonJahrgang', 'belegungVonAbschnitt', 'belegungBisJahrgang',
  'belegungBisAbschnitt', 'referenzniveau', 'hatKleinesLatinum', 'hatLatinum', 'hatGraecum', 'hatHebraicum',
] as const
const ABSCHLUSS = ['pruefungsordnung', 'idAbschluss', 'idAbschlussBerufsbildend', 'idAbschlussart', 'istAbschlussPrognose'] as const
const KLASSE = [
  'kuerzel', 'parallelitaet', 'sortierung', 'teilstandort', 'beschreibung', 'idAllgemeinbildendOrganisationsform',
  'idBerufsbildendOrganisationsform', 'idWeiterbildungOrganisationsform', 'pruefungsordnung', 'idSchulgliederung', 'idKlassenart',
  'idFachklasse', 'beginnSommersemester', 'istJva', 'istReformpaedagogik',
] as const
const LEHRER_STAMM = [
  'kuerzel', 'kuerzelStatistik', 'personalTyp', 'anrede', 'titel', 'amtsbezeichnung', 'nachname', 'vorname', 'geschlecht',
  'geburtsdatum', 'idStaatsangehoerigkeit', 'strassenname', 'hausnummer', 'hausnummerZusatz', 'istSichtbar', 'istRelevantFuerStatistik',
] as const
const LEHRER_PERSONAL = ['identNrTeil1', 'identNrTeil2SerNr', 'zugangsdatum', 'zugangsgrund', 'abgangsdatum', 'abgangsgrund'] as const
const LEHRER_ABSCHNITT = ['pflichtstundensoll', 'idRechtsverhaeltnis', 'idBeschaeftigungsart', 'idEinsatzstatus', 'stammschulnummer'] as const
const SCHULE = ['dauerUnterrichtseinheit', 'idGebundenerGanztag', 'istOffenerGanztag', 'idFormOffenerGanztag'] as const
const KURS = [
  'kuerzel', 'kursartAllg', 'sortierung', 'istSichtbar', 'idKursFortschreibungsart', 'schulnummer', 'istEpochalunterricht',
  'bezeichnungZeugnis',
] as const
const LEISTUNG = ['kursart', 'abifach', 'istZP10oderZKEF', 'aufZeugnis', 'istEpochal'] as const

/** Feld der Personalabschnittsdaten, Pfad zum Anlegen, Bezeichnung */
const ANRECHNUNGEN = [
  ['anrechnungen', 'anrechnung', 'Anrechnung'],
  ['mehrleistung', 'mehrleistung', 'Mehrleistung'],
  ['minderleistung', 'minderleistung', 'Minderleistung'],
] as const

const EINSATZ_A = 1
/** Einsatzstatus B: nicht Stammschule, aber auch hier tätig */
const EINSATZ_B = 2

// ── Ausführung ───────────────────────────────────────────────────────────────

export interface Anzahlen { lehrer: number; klassen: number; schueler: number; kurse: number; leistungen: number }
export interface Ergebnis {
  protokoll: Protokolleintrag[]
  anzahl: Anzahlen
  soll: Anzahlen
}

function meldung(e: unknown): string {
  if (isAxiosError(e)) {
    const d = e.response?.data
    const text = typeof d === 'string' ? d : typeof d?.message === 'string' ? d.message : ''
    return `${e.config?.method?.toUpperCase()} ${e.config?.url}: HTTP ${e.response?.status ?? '–'} ${text.slice(0, 200)}`.trim()
  }
  return e instanceof Error ? e.message : String(e)
}

/** Fehler, nach denen weitere Aufrufe sinnlos sind: Anmeldung abgelehnt oder Server nicht erreichbar */
function istAbbruch(e: unknown): boolean {
  return isAxiosError(e) && (!e.response || e.response.status === 401)
}

export async function uebertrage(
  daten: Quelldaten,
  plan: Plan,
  quelle: Api,
  ziel: Api,
  onFortschritt: (f: Fortschritt) => void = () => {},
): Promise<Ergebnis> {
  if (plan.sperren.length) throw new Error(plan.sperren.join(' '))
  const protokoll: Protokolleintrag[] = []
  const warnung = (bereich: string, text: string) => protokoll.push({ art: 'warnung', bereich, text })

  /** Fehler eines Datensatzes landen im Protokoll, der Lauf geht weiter (ADR 0008) */
  async function versuche(bereich: string, was: string, fn: () => Promise<unknown>): Promise<boolean> {
    try {
      await fn()
      return true
    } catch (e) {
      if (istAbbruch(e)) throw e
      protokoll.push({ art: 'fehler', bereich, text: `${was}: ${meldung(e)}` })
      return false
    }
  }

  for (const s of plan.ausgelassen) {
    warnung('Schüler', `${s.nachname}, ${s.vorname} (${s.klasse}, ID ${s.id}) ausgelassen: Stammschule ${s.zuordnung}`)
  }

  // ── 1. Grundgerüst ────────────────────────────────────────────────────────
  onFortschritt({ schritt: 'Abschnitte und Kataloge', fertig: 0, gesamt: 1 })

  // Abschnitte: aktueller ist durch die Initialisierung vorhanden, der Vorabschnitt wird davor angelegt
  const abschnittZiel: Partial<Record<AbschnittArt, number>> = {}
  let stammZiel = await ziel.get<Satz>('/schule/stammdaten')
  abschnittZiel.aktuell = stammZiel.idSchuljahresabschnitt
  if (daten.idVorab != null) {
    const gesucht = (daten.schulstammdaten.abschnitte as Satz[]).find(a => a.id === daten.idVorab)!
    const finde = () => (stammZiel.abschnitte as Satz[]).find(a => a.schuljahr === gesucht.schuljahr && a.abschnitt === gesucht.abschnitt)
    if (!finde()) {
      await ziel.post('/schule/schuljahresabschnitte/vor-erstem')
      stammZiel = await ziel.get<Satz>('/schule/stammdaten')
    }
    const vorab = finde()
    if (!vorab) throw new Error('Der Vorabschnitt konnte in der Statistik-Datenbank nicht angelegt werden.')
    abschnittZiel.vorabschnitt = vorab.id
  }

  await versuche('Schule', 'Schulstammdaten', () => ziel.patch('/schule/stammdaten', felder(daten.schulstammdaten, SCHULE)))

  /** Gleicht einen Katalog ab und legt fehlende, benötigte Einträge im Ziel an */
  async function katalog(
    pfad: string, anlegen: string, schluessel: (e: Satz) => string, benoetigt: Set<number>, bereich: string,
    body: (e: Satz) => Satz = e => Object.fromEntries(Object.entries(e).filter(([k, w]) => k !== 'id' && k !== 'referenziertInAnderenTabellen' && w !== null)),
  ): Promise<Map<number, number>> {
    if (benoetigt.size === 0) return new Map()
    const [q, z] = await Promise.all([quelle.get<Satz[]>(pfad), ziel.get<Satz[]>(pfad)])
    const { ids, fehlend } = katalogAbgleich(q.filter(e => benoetigt.has(e.id)), z, schluessel)
    for (const e of fehlend) {
      await versuche(bereich, `Katalogeintrag ${schluessel(e)}`, async () => {
        ids.set(e.id, (await ziel.post<Satz>(anlegen, body(e))).id)
      })
    }
    return ids
  }

  // Schülerdaten vorab lesen: daraus ergibt sich, welche Katalogeinträge gebraucht werden
  const gelesen = await parallel(plan.schueler, LESEN_GLEICHZEITIG, async zeile => {
    const [stamm, besuch, sprachen] = await Promise.all([
      quelle.get<Satz>(`/schueler/${zeile.id}/stammdaten`),
      quelle.get<Satz>(`/schueler/${zeile.id}/schulbesuch`),
      quelle.get<Satz[]>(`/schueler/${zeile.id}/sprachen/belegungen`),
    ])
    const la = daten.lernabschnitte.get(`${zeile.abschnitt}:${zeile.id}`) ?? null
    const abschluss = zeile.abschnitt === 'vorabschnitt' && la
      ? await quelle.get<Satz>(`/abschluesse/schueler/lernabschnittsdaten/${la.id}`)
      : null
    return { zeile, stamm, besuch, la, sprachen: sprachen ?? [], abschluss }
  }, fertig => onFortschritt({ schritt: 'Schülerdaten lesen', fertig, gesamt: plan.schueler.length }))

  const benoetigt = (werte: unknown[]) => new Set(werte.filter((w): w is number => typeof w === 'number'))
  const klassenVorhanden = plan.klassen.map(k => k.quelle)

  const jahrgang = await katalog('/jahrgaenge', '/jahrgaenge/create', e => e.kuerzel,
    benoetigt([...klassenVorhanden.map(k => k.idJahrgang), ...gelesen.map(g => g.la?.jahrgangID), ...gelesen.map(g => g.besuch.idEntlassjahrgangDieseSchule)]),
    'Jahrgänge', e => felder(e, ['kuerzel', 'kurzbezeichnung', 'idJahrgangStatistik', 'bezeichnung', 'sortierung', 'idSchulgliederung', 'istSichtbar']))
  const religion = await katalog('/schule/religionen', '/schule/religionen/create', e => e.bezeichnung,
    benoetigt(gelesen.map(g => g.stamm.religionID)), 'Religionen')
  const entlassgrund = await katalog('/entlassgruende', '/entlassgruende/create', e => e.bezeichnung,
    benoetigt(gelesen.flatMap(g => [g.besuch.idEntlassgrundVorherigeSchule, g.besuch.idEntlassgrundDieseSchule])), 'Entlassgründe')
  const kindergarten = await katalog('/kindergaerten', '/kindergarten/create', e => `${e.bezeichnung}|${e.plz}`,
    benoetigt(gelesen.map(g => g.besuch.idKindergarten)), 'Kindergärten')
  const foerderschwerpunkt = await katalog('/foerderschwerpunkte', '/foerderschwerpunkte/create', e => e.kuerzelStatistik ?? e.kuerzel,
    benoetigt(gelesen.flatMap(g => [g.la?.foerderschwerpunkt1ID, g.la?.foerderschwerpunkt2ID])), 'Förderschwerpunkte')
  const fach = await katalog('/faecher', '/faecher/create', e => e.kuerzel,
    benoetigt([
      ...plan.lehrer.flatMap(l => l.quelle.unterrichtsfaecher.map(u => u.idFach)),
      ...gelesen.flatMap(g => ((g.la?.leistungsdaten ?? []) as Satz[]).map(l => l.fachID)),
      ...plan.einheiten.map(e => e.kurs?.idFach),
    ]), 'Fächer')

  // Katalog Schulen: Herkunfts-/aufnehmende Schulen der Schüler und Stammschulen der Lehrkräfte
  const schulenQuelle = await quelle.get<Satz[]>('/schule/schulen')
  const stammschulnummern = new Set(plan.lehrer.map(l => String(abschnittsdaten(l.quelle, daten.idAktuell)?.stammschulnummer ?? '')))
  const schulSchluessel = (e: Satz) => e.schulnummerStatistik || e.name
  const schule = await katalog('/schule/schulen', '/schule/schulen/create', schulSchluessel,
    benoetigt([
      ...gelesen.flatMap(g => [g.besuch.idVorherigeSchule, g.besuch.idAufnehmendeSchule]),
      ...schulenQuelle.filter(e => stammschulnummern.has(e.schulnummerStatistik)).map(e => e.id),
    ]),
    'Schulen', e => felder(e, ['kuerzel', 'kurzbezeichnung', 'schulnummerStatistik', 'name', 'idSchulform', 'strassenname', 'hausnummer', 'zusatzHausnummer', 'plz', 'ort', 'telefon', 'fax', 'email', 'sortierung', 'istSichtbar']))

  const [orteQuelle, orteZiel] = await Promise.all([quelle.get<Satz[]>('/orte'), ziel.get<Satz[]>('/orte')])
  const ort = katalogAbgleich(orteQuelle, orteZiel, o => `${o.plz}|${o.ortsname}`).ids

  /** Katalogwert umschlüsseln; fehlt der Eintrag im Ziel, bleibt das Feld leer und wird protokolliert */
  function um(ids: Map<number, number>, id: unknown, was: string): number | undefined {
    if (typeof id !== 'number') return undefined
    const neu = ids.get(id)
    if (neu === undefined) warnung(was, `Eintrag mit ID ${id} fehlt im Ziel, Feld bleibt leer`)
    return neu
  }

  // ── 2. Lehrkräfte ─────────────────────────────────────────────────────────
  const ohneStammschule = plan.lehrer.filter(l => !String(abschnittsdaten(l.quelle, daten.idAktuell)?.stammschulnummer ?? '').trim())
  for (const l of ohneStammschule) {
    warnung('Lehrkräfte', `${l.quelle.kuerzel} hat keine Stammschule: Anrechnungen, Mehr- und Minderleistungen werden nicht übertragen`)
  }
  const lehrerIds = new Map<number, number>()
  for (const [i, { quelle: l, istStammschule }] of plan.lehrer.entries()) {
    onFortschritt({ schritt: 'Lehrkräfte', fertig: i, gesamt: plan.lehrer.length })
    const name = `${l.kuerzel} (${l.stammdaten.nachname})`
    await versuche('Lehrkräfte', name, async () => {
      const neu = await ziel.post<Satz>('/lehrer/create', {
        ...felder(l.stammdaten, LEHRER_STAMM),
        wohnortID: um(ort, l.stammdaten.wohnortID, `Wohnort ${name}`),
        leitungsfunktionen: [],
      })
      lehrerIds.set(l.id, neu.id)

      const personal = felder(l.personaldaten, LEHRER_PERSONAL)
      if (Object.keys(personal).length) await versuche('Lehrkräfte', `${name} Personaldaten`, () => ziel.patch(`/lehrer/${neu.id}/personaldaten`, personal))

      // Der Server legt Abschnittsdaten zu den vorhandenen Abschnitten selbst an
      const angelegt = (await ziel.get<Satz>(`/lehrer/${neu.id}/personaldaten`)).abschnittsdaten as Satz[]
      const paare: [AbschnittArt, number | null][] = [['aktuell', daten.idAktuell], ['vorabschnitt', daten.idVorab]]
      for (const [art, id] of paare) {
        const q = id != null ? abschnittsdaten(l, id) : null
        if (!q) continue
        const body: Satz = felder(q, LEHRER_ABSCHNITT)
        const stamm = String(q.stammschulnummer ?? '').trim()
        const stunden = plan.stunden.get(l.id) ?? {}
        const abgeordnet = Object.entries(stunden).some(([sn, h]) => sn !== stamm && h > 0)
        if (art === 'aktuell' && typeof q.pflichtstundensoll === 'number') {
          body.pflichtstundensoll = teilePflichtstunden(q.pflichtstundensoll, stamm, stunden)[plan.schulnummer] ?? 0
        }
        if (!istStammschule) body.idEinsatzstatus = EINSATZ_B
        else if (abgeordnet) body.idEinsatzstatus = EINSATZ_A
        let idAbschnittsdaten: number | undefined = angelegt.find(a => a.idSchuljahresabschnitt === abschnittZiel[art])?.id
        await versuche('Lehrkräfte', `${name} Abschnittsdaten`, async () => {
          if (idAbschnittsdaten !== undefined) await ziel.patch(`/lehrer/personalabschnittsdaten/${idAbschnittsdaten}`, body)
          else idAbschnittsdaten = (await ziel.post<Satz>('/lehrer/personalabschnittsdaten', { ...body, idLehrer: neu.id, idSchuljahresabschnitt: abschnittZiel[art], anrechnungen: [], mehrleistung: [], minderleistung: [], funktionen: [] })).id
        })
        // Anrechnungen, Mehr- und Minderleistungen zählen nur einmal: an der Stammschule
        if (istStammschule && idAbschnittsdaten !== undefined) {
          for (const [liste, pfad, was] of ANRECHNUNGEN) {
            for (const a of (q[liste] ?? []) as Satz[]) {
              await versuche('Lehrkräfte', `${name} ${was}`, () => ziel.post(`/lehrer/personalabschnittsdaten/${pfad}/add`,
                { ...felder(a, ['idGrund', 'anzahl']), idAbschnittsdaten }))
            }
          }
        }
        if (q.funktionen?.length) warnung('Lehrkräfte', `${name}: schulinterne Funktionen werden noch nicht übertragen`)
      }

      for (const f of (l.stammdaten.leitungsfunktionen ?? []) as Satz[]) {
        await versuche('Lehrkräfte', `${name} Leitungsfunktion`, () => ziel.post('/lehrer/schulleitung', {
          ...felder(f, ['idLeitungsfunktion', 'bezeichnung', 'datumBeginnLeitungsfunktion', 'datumEndeLeitungsfunktion']), idLehrer: neu.id,
        }))
      }

      for (const a of l.personaldaten.lehraemter ?? []) {
        await versuche('Lehrkräfte', `${name} Lehramt`, async () => {
          const lehramt = await ziel.post<Satz>('/lehrer/personaldaten/lehramt', {
            ...felder(a, ['idKatalogLehramt', 'idAnerkennungsgrund']), idLehrer: neu.id,
          })
          for (const b of a.lehrbefaehigungen ?? []) {
            await versuche('Lehrkräfte', `${name} Lehrbefähigung`, () => ziel.post('/lehrer/personaldaten/lehramt/lehrbefaehigung',
              { ...felder(b, ['idLehrbefaehigung', 'idAnerkennungsgrund']), idLehramt: lehramt.id }))
          }
          for (const f of a.fachrichtungen ?? []) {
            await versuche('Lehrkräfte', `${name} Fachrichtung`, () => ziel.post('/lehrer/personaldaten/lehramt/fachrichtungen',
              { ...felder(f, ['idFachrichtung', 'idAnerkennungsgrund']), idLehramt: lehramt.id }))
          }
        })
      }

      for (const u of l.unterrichtsfaecher) {
        const idFach = um(fach, u.idFach, `Unterrichtsfach ${name}`)
        if (idFach === undefined) continue
        await versuche('Lehrkräfte', `${name} Unterrichtsfach`, () => ziel.post('/lehrer/personaldaten/unterrichtsfach',
          { ...felder(u, ['istSek1', 'istSek2', 'bemerkung', 'gueltigVon', 'gueltigBis']), idFach, idLehrer: neu.id }))
      }
    })
  }

  // ── 3. Klassen ────────────────────────────────────────────────────────────
  const klassenIds = new Map<number, number>()
  for (const [i, { quelle: k, abschnitt }] of plan.klassen.entries()) {
    onFortschritt({ schritt: 'Klassen', fertig: i, gesamt: plan.klassen.length })
    await versuche('Klassen', k.kuerzel, async () => {
      const neu = await ziel.post<Satz>('/klassen/create', {
        ...felder(k.roh, KLASSE),
        idSchuljahresabschnitt: abschnittZiel[abschnitt],
        idJahrgang: um(jahrgang, k.idJahrgang, `Jahrgang der Klasse ${k.kuerzel}`),
      })
      klassenIds.set(k.id, neu.id)
      const leitungen = k.klassenLeitungen.map(id => lehrerIds.get(id)).filter(id => id !== undefined)
      if (leitungen.length) await versuche('Klassen', `${k.kuerzel} Klassenleitung`, () => ziel.patch(`/klassen/${neu.id}`, { klassenLeitungen: leitungen }))
    })
  }

  // ── 4. Kurse ──────────────────────────────────────────────────────────────
  const zahl = (ids: Map<number, number>) => (id: unknown) => (typeof id === 'number' ? ids.get(id) : undefined)
  const lehrerId = zahl(lehrerIds)
  /** Stunden des Einsatzes `i` einer Einheit in diesem Ziel */
  const anteil = (e: Einheit, i: number) => plan.aufteilung.get(`${e.schluessel}|${i}`)?.[plan.schulnummer] ?? 0
  const einheitMap = new Map(plan.einheiten.map(e => [e.schluessel, e]))
  const kursIds = new Map<string, number>()
  const kurse = plan.einheiten.filter(e => e.kurs)
  for (const [i, e] of kurse.entries()) {
    onFortschritt({ schritt: 'Kurse', fertig: i, gesamt: kurse.length })
    const k = e.kurs!
    await versuche('Kurse', e.bezeichnung, async () => {
      const neu = await ziel.post<Satz>('/kurse/create', {
        ...felder(k, KURS),
        idSchuljahresabschnitt: abschnittZiel[e.abschnitt],
        idJahrgaenge: ((k.idJahrgaenge ?? []) as number[]).map(id => jahrgang.get(id)).filter(id => id !== undefined),
        idFach: um(fach, k.idFach, `Fach des Kurses ${e.bezeichnung}`),
        idLehrer: lehrerId(k.idLehrer),
        wochenstunden: k.wochenstunden,
        wochenstundenLehrer: anteil(e, 0),
      })
      kursIds.set(e.schluessel, neu.id)
      for (const [n, w] of ((k.weitereLehrer ?? []) as Satz[]).entries()) {
        await versuche('Kurse', `${e.bezeichnung} weitere Lehrkraft`, () => ziel.post(`/kurse/${neu.id}/kursLehrer/create`,
          { idKurs: neu.id, idLehrer: lehrerId(w.idLehrer), wochenstundenLehrer: anteil(e, n + 1) }))
      }
    })
  }
  for (const e of plan.einheiten.filter(istGemischt)) {
    const je = e.einsaetze.map((x, i) => `${x.stunden} Lehrerstunden, davon hier ${anteil(e, i)}`).join('; ')
    protokoll.push({ art: 'info', bereich: 'Gemischter Unterricht', text: `${e.bezeichnung}: ${je}` })
  }

  // ── 5. Schüler ────────────────────────────────────────────────────────────
  const klasseVon = new Map<string, number>()
  for (const { quelle: k, abschnitt } of plan.klassen) for (const s of k.schueler) klasseVon.set(`${abschnitt}:${s.id}`, k.id)

  for (const [i, g] of gelesen.entries()) {
    onFortschritt({ schritt: 'Schüler übertragen', fertig: i, gesamt: gelesen.length })
    const { zeile, stamm, besuch, la } = g
    const name = `${zeile.nachname}, ${zeile.vorname} (${zeile.klasse}, ID ${zeile.id})`
    const idKlasse = klassenIds.get(klasseVon.get(`${zeile.abschnitt}:${zeile.id}`)!)
    if (idKlasse === undefined) {
      protokoll.push({ art: 'fehler', bereich: 'Schüler', text: `${name}: Klasse fehlt im Ziel` })
      continue
    }
    const idAbschnitt = abschnittZiel[zeile.abschnitt]!
    await versuche('Schüler', name, async () => {
      const idJahrgang = um(jahrgang, la?.jahrgangID, `Jahrgang von ${name}`)
      const neu = await ziel.post<Satz>('/schueler/create', { ...felder(stamm, SCHUELER_NEU), idSchuljahresabschnitt: idAbschnitt, idJahrgang, idKlasse })

      await versuche('Schüler', `${name} Stammdaten`, () => ziel.patch(`/schueler/${neu.id}/stammdaten`, {
        ...felder(stamm, SCHUELER_STAMM),
        wohnortID: um(ort, stamm.wohnortID, `Wohnort von ${name}`),
        religionID: um(religion, stamm.religionID, `Religion von ${name}`),
      }))

      let idLernabschnitt: number | undefined
      if (la) {
        await versuche('Schüler', `${name} Lernabschnitt`, async () => {
          idLernabschnitt = (await ziel.get<Satz[]>(`/schueler/${neu.id}/lernabschnitte`)).find(a => a.schuljahresabschnitt === idAbschnitt)?.id
          if (idLernabschnitt === undefined) throw new Error('Lernabschnitt wurde nicht angelegt')
          await ziel.patch(`/schueler/lernabschnittsdaten/${idLernabschnitt}`, {
            ...felder(la, LERNABSCHNITT),
            // -1 steht für „kein Vermerk“ und wird beim Schreiben abgelehnt
            idVersetzungsvermerk: la.idVersetzungsvermerk >= 0 ? la.idVersetzungsvermerk : undefined,
            foerderschwerpunkt1ID: um(foerderschwerpunkt, la.foerderschwerpunkt1ID, `Förderschwerpunkt von ${name}`),
            foerderschwerpunkt2ID: um(foerderschwerpunkt, la.foerderschwerpunkt2ID, `Förderschwerpunkt von ${name}`),
            sonderpaedagogeID: lehrerIds.get(la.sonderpaedagogeID),
          })
        })
      }

      await versuche('Schüler', `${name} Schulbesuch`, () => ziel.patch(`/schueler/${neu.id}/schulbesuch`, {
        ...felder(besuch, SCHULBESUCH),
        idVorherigeSchule: um(schule, besuch.idVorherigeSchule, `Herkunftsschule von ${name}`),
        idAufnehmendeSchule: um(schule, besuch.idAufnehmendeSchule, `Aufnehmende Schule von ${name}`),
        idEntlassgrundVorherigeSchule: um(entlassgrund, besuch.idEntlassgrundVorherigeSchule, `Entlassgrund von ${name}`),
        idEntlassgrundDieseSchule: um(entlassgrund, besuch.idEntlassgrundDieseSchule, `Entlassgrund von ${name}`),
        idEntlassjahrgangDieseSchule: um(jahrgang, besuch.idEntlassjahrgangDieseSchule, `Entlassjahrgang von ${name}`),
        idKindergarten: um(kindergarten, besuch.idKindergarten, `Kindergarten von ${name}`),
      }))
      if (besuch.merkmale?.length || besuch.bisherBesuchteSchulen?.length) {
        warnung('Schüler', `${name}: Merkmale und bisher besuchte Schulen werden noch nicht übertragen`)
      }

      if (idLernabschnitt !== undefined) {
        for (const l of (la?.leistungsdaten ?? []) as Satz[]) {
          await versuche('Unterricht', `${name}, Fach-ID ${l.fachID}`, async () => {
            const schluessel = einheitSchluessel(zeile.abschnitt, la!.klassenID, l)
            const e = einheitMap.get(schluessel)!
            const kursID = l.kursID != null ? kursIds.get(schluessel) : undefined
            if (l.kursID != null && kursID === undefined) throw new Error('Kurs fehlt im Ziel')
            const gemischt = istGemischt(e)
            // Klassenunterricht zählt für die Lehrkraft nur in einer Datenbank: sonst ohne Lehrkraft
            const ohneLehrkraft = !e.kurs && gemischt && e.einsaetze[0].stunden > 0 && anteil(e, 0) === 0
            // Index der Zusatzkraft: nach der Lehrkraft und den weiteren Lehrkräften
            const zusatz = e.einsaetze.length - 1
            await ziel.post('/schueler/leistungsdaten/create', {
              ...felder(l, LEISTUNG),
              lernabschnittID: idLernabschnitt,
              fachID: um(fach, l.fachID, `Fach von ${name}`),
              kursID,
              lehrerID: ohneLehrkraft ? undefined : lehrerId(l.lehrerID),
              wochenstunden: l.wochenstunden,
              zusatzkraftID: lehrerId(l.zusatzkraftID),
              zusatzkraftWochenstunden: l.zusatzkraftID == null ? undefined : gemischt ? Math.round(anteil(e, zusatz)) : l.zusatzkraftWochenstunden,
            })
          })
        }
      }

      for (const sp of g.sprachen) {
        await versuche('Schüler', `${name} Sprache ${sp.sprache}`, () => ziel.post(`/schueler/${neu.id}/sprachen/belegungen`, felder(sp, SPRACHBELEGUNG)))
      }

      if (g.abschluss?.idAbschlussart != null && idLernabschnitt !== undefined) {
        const body = felder(g.abschluss, ABSCHLUSS)
        await versuche('Schüler', `${name} Abschluss`, () => ziel.patch(`/abschluesse/schueler/lernabschnittsdaten/${idLernabschnitt}`, body))
      }
    })
  }

  // ── 6. Abgleich (ADR 0007, Ebene 3) ───────────────────────────────────────
  onFortschritt({ schritt: 'Abgleich', fertig: 0, gesamt: 1 })
  const zielKlassen: Satz[] = []
  for (const id of Object.values(abschnittZiel)) zielKlassen.push(...await ziel.get<Satz[]>(`/klassen/details/abschnitt/${id}`))
  let anzahlKurse = 0
  for (const id of Object.values(abschnittZiel)) anzahlKurse += (await ziel.get<Satz[]>(`/kurse/abschnitt/${id}`)).length
  const zielSchueler = Object.entries(abschnittZiel).flatMap(([art, idAbschnitt]) =>
    zielKlassen.filter(k => k.idSchuljahresabschnitt === idAbschnitt).flatMap(k => ((k.schueler ?? []) as Satz[]).map(s => ({ art, id: s.id, idAbschnitt }))))
  const leistungen = await parallel(zielSchueler, LESEN_GLEICHZEITIG, async s =>
    (await ziel.get<Satz[]>(`/schueler/lernabschnittsdaten/${s.id}/${s.idAbschnitt}`)).reduce((n, a) => n + (a.leistungsdaten?.length ?? 0), 0))
  const anzahl: Anzahlen = {
    lehrer: (await ziel.get<Satz[]>('/lehrer')).length,
    klassen: zielKlassen.length,
    schueler: zielSchueler.length,
    kurse: anzahlKurse,
    leistungen: leistungen.reduce((a, b) => a + b, 0),
  }
  const soll: Anzahlen = {
    lehrer: plan.lehrer.length, klassen: plan.klassen.length, schueler: plan.schueler.length,
    kurse: kurse.length, leistungen: plan.anzahlLeistungen,
  }
  for (const k of Object.keys(soll) as (keyof typeof soll)[]) {
    if (anzahl[k] !== soll[k]) protokoll.push({ art: 'fehler', bereich: 'Abgleich', text: `${k}: ${anzahl[k]} im Ziel, ${soll[k]} erwartet` })
  }
  return { protokoll, anzahl, soll }
}
