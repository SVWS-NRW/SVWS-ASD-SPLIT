import {
  BESCHAEFTIGUNG_VOLLZEIT, EINSATZSTATUS, OHNE_ZUORDNUNG,
  type AbschnittArt, type LehrerZeile, type SchuelerZeile, type Stammschule, type Unterrichtseinheit,
  type ZuordnungsStatus,
} from '@/models/Zuordnung'

const SCHULNUMMER = /^\d{6}$/

// ── Schulnummern ─────────────────────────────────────────────────────────────

export interface VermerkartRoh { id: number; bezeichnung: string | null }
export interface SchulkatalogEintrag { schulnummer: string; kuerzel: string | null; kurzbezeichnung: string | null }

/** Vermerkarten, deren Bezeichnung eine 6-stellige Schulnummer ist (ADR 0015), sortiert nach Schulnummer. */
export function stammschulenAusVermerkarten(arten: VermerkartRoh[], katalog: SchulkatalogEintrag[]): Stammschule[] {
  return arten
    .map(a => ({ id: a.id, sn: (a.bezeichnung ?? '').trim() }))
    .filter(a => SCHULNUMMER.test(a.sn))
    .sort((a, b) => a.sn.localeCompare(b.sn))
    .map((a, i) => {
      const k = katalog.find(e => e.schulnummer === a.sn)
      return { schulnummer: a.sn, idVermerkart: a.id, kuerzel: k?.kuerzel ?? null, bezeichnung: k?.kurzbezeichnung ?? null, farbe: i + 1 }
    })
}

// ── Schüler ──────────────────────────────────────────────────────────────────

export interface KlasseRoh {
  id: number
  kuerzel: string
  jahrgang: string
  schueler: { id: number; nachname: string; vorname: string; status: number | null }[]
}

export const STATUS_ABSCHLUSS = 8
export const STATUS_ABGANG = 9

/**
 * Schülerzeilen eines Abschnitts. Im Vorabschnitt zählen nur Abschluss- und Abgangsschüler (ADR 0016).
 * `vermerke`: idSchueler → Schulnummern mit Vermerk.
 */
export function schuelerZeilen(
  klassen: KlasseRoh[],
  abschnitt: AbschnittArt,
  vermerke: Map<number, Set<string>>,
): SchuelerZeile[] {
  const zeilen: SchuelerZeile[] = []
  const gesehen = new Set<number>()
  for (const k of klassen) {
    for (const s of k.schueler) {
      if (gesehen.has(s.id)) continue
      if (abschnitt === 'vorabschnitt' && s.status !== STATUS_ABSCHLUSS && s.status !== STATUS_ABGANG) continue
      gesehen.add(s.id)
      const schulnummern = [...(vermerke.get(s.id) ?? [])].sort()
      zeilen.push({
        id: s.id, nachname: s.nachname, vorname: s.vorname, status: s.status,
        klasse: k.kuerzel, jahrgang: k.jahrgang, abschnitt, schulnummern,
        zuordnung: zuordnungsStatus(schulnummern),
      })
    }
  }
  return zeilen.sort((a, b) => a.klasse.localeCompare(b.klasse, 'de') || a.nachname.localeCompare(b.nachname, 'de') || a.vorname.localeCompare(b.vorname, 'de'))
}

export function zuordnungsStatus(schulnummern: string[]): ZuordnungsStatus {
  if (schulnummern.length === 0) return 'offen'
  return schulnummern.length === 1 ? 'zugeordnet' : 'mehrdeutig'
}

/** Schlüssel, unter dem ein Schüler gezählt wird: seine Schulnummer oder OHNE_ZUORDNUNG */
export function zaehlSchluessel(z: Pick<SchuelerZeile, 'zuordnung' | 'schulnummern'>): string {
  return z.zuordnung === 'zugeordnet' ? z.schulnummern[0] : OHNE_ZUORDNUNG
}

export interface MatrixZeile { bezeichnung: string; werte: Record<string, number>; summe: number }

/** Übersicht Jahrgang × Zuordnung (Schulnummern, 'offen', 'mehrdeutig'). */
export function jahrgangsMatrix(zeilen: SchuelerZeile[]): MatrixZeile[] {
  const jeJahrgang = new Map<string, MatrixZeile>()
  for (const z of zeilen) {
    const zeile = jeJahrgang.get(z.jahrgang) ?? { bezeichnung: z.jahrgang, werte: {}, summe: 0 }
    const spalte = z.zuordnung === 'zugeordnet' ? z.schulnummern[0] : z.zuordnung
    zeile.werte[spalte] = (zeile.werte[spalte] ?? 0) + 1
    zeile.summe++
    jeJahrgang.set(z.jahrgang, zeile)
  }
  return [...jeJahrgang.values()].sort((a, b) => a.bezeichnung.localeCompare(b.bezeichnung, 'de', { numeric: true }))
}

// ── Unterricht ───────────────────────────────────────────────────────────────

export interface LeistungRoh { fachID: number; kursID: number | null; lehrerID: number | null; wochenstunden: number | null }
export interface KlassenLeistungen { klasse: string; idKlasse: number; idSchueler: number; leistungen: LeistungRoh[] }
export interface KursRoh { id: number; kuerzel: string; idFach: number | null; idLehrer: number | null; wochenstunden: number; wochenstundenLehrer: number | null; schueler: number[] }

/**
 * Unterrichtseinheiten des Abschnitts: Klassenunterricht je Klasse, Fach und Lehrkraft sowie Kurse.
 * `zuordnung`: idSchueler → Zählschlüssel (Schulnummer oder OHNE_ZUORDNUNG).
 */
export function unterrichtseinheiten(
  klassenLeistungen: KlassenLeistungen[],
  kurse: KursRoh[],
  faecher: Map<number, string>,
  zuordnung: Map<number, string>,
): Unterrichtseinheit[] {
  const einheiten = new Map<string, Unterrichtseinheit>()
  for (const kl of klassenLeistungen) {
    for (const l of kl.leistungen) {
      if (l.kursID != null) continue
      const schluessel = `k:${kl.idKlasse}:${l.fachID}:${l.lehrerID ?? '-'}`
      let e = einheiten.get(schluessel)
      if (!e) {
        const fach = faecher.get(l.fachID) ?? `Fach ${l.fachID}`
        e = { schluessel, art: 'klasse', bezeichnung: `${kl.klasse} ${fach}`, fach, lehrerId: l.lehrerID, wochenstunden: l.wochenstunden ?? 0, schueler: [], schuelerJeSchulnummer: {}, stundenJeSchulnummer: {} }
        einheiten.set(schluessel, e)
      }
      e.schueler.push(kl.idSchueler)
    }
  }
  for (const k of kurse) {
    const fach = k.idFach != null ? faecher.get(k.idFach) ?? `Fach ${k.idFach}` : ''
    einheiten.set(`c:${k.id}`, {
      schluessel: `c:${k.id}`, art: 'kurs', bezeichnung: k.kuerzel, fach, lehrerId: k.idLehrer,
      wochenstunden: k.wochenstundenLehrer ?? k.wochenstunden, schueler: [...k.schueler], schuelerJeSchulnummer: {}, stundenJeSchulnummer: {},
    })
  }
  for (const e of einheiten.values()) {
    for (const id of e.schueler) {
      const sn = zuordnung.get(id) ?? OHNE_ZUORDNUNG
      e.schuelerJeSchulnummer[sn] = (e.schuelerJeSchulnummer[sn] ?? 0) + 1
    }
    e.stundenJeSchulnummer = stundenAnteile(e.wochenstunden, e.schuelerJeSchulnummer)
  }
  return [...einheiten.values()]
}

/** Verteilt Wochenstunden anteilig nach Schülerzahl (rechnerischer Vorschlag, ADR 0018/0019). */
export function stundenAnteile(wochenstunden: number, schuelerJeSchulnummer: Record<string, number>): Record<string, number> {
  const gesamt = Object.values(schuelerJeSchulnummer).reduce((a, b) => a + b, 0)
  if (gesamt === 0) return {}
  return Object.fromEntries(Object.entries(schuelerJeSchulnummer).map(([sn, n]) => [sn, wochenstunden * n / gesamt]))
}

export function istGemischt(e: Unterrichtseinheit): boolean {
  return Object.keys(e.schuelerJeSchulnummer).filter(sn => sn !== OHNE_ZUORDNUNG).length > 1
}

// ── Lehrkräfte ───────────────────────────────────────────────────────────────

export interface LehrerRoh { id: number; kuerzel: string; nachname: string; vorname: string }
export interface PersonalabschnittRoh {
  stammschulnummer: string | null
  idEinsatzstatus: number | null
  pflichtstundensoll: number | null
  idBeschaeftigungsart: number | null
}

const RUNDUNG = 1e-9

export function lehrerZeilen(
  lehrer: LehrerRoh[],
  personal: Map<number, PersonalabschnittRoh | null>,
  einheiten: Unterrichtseinheit[],
  schulnummern: string[],
): LehrerZeile[] {
  const jeLehrer = new Map<number, Unterrichtseinheit[]>()
  for (const e of einheiten) {
    if (e.lehrerId == null) continue
    jeLehrer.set(e.lehrerId, [...(jeLehrer.get(e.lehrerId) ?? []), e])
  }
  return lehrer.map(l => {
    const p = personal.get(l.id) ?? null
    const eigene = (jeLehrer.get(l.id) ?? []).sort((a, b) => a.bezeichnung.localeCompare(b.bezeichnung, 'de', { numeric: true }))
    const stundenJeSchulnummer: Record<string, number> = {}
    for (const e of eigene) {
      for (const [sn, h] of Object.entries(e.stundenJeSchulnummer)) stundenJeSchulnummer[sn] = (stundenJeSchulnummer[sn] ?? 0) + h
    }
    const stamm = p?.stammschulnummer?.trim() || null
    const abordnungen = schulnummern
      .filter(sn => sn !== stamm && (stundenJeSchulnummer[sn] ?? 0) > RUNDUNG)
      .map(sn => ({ schulnummer: sn, stunden: stundenJeSchulnummer[sn] }))
    const einsatzstatus = p?.idEinsatzstatus != null ? EINSATZSTATUS[p.idEinsatzstatus] ?? null : null
    return {
      id: l.id, kuerzel: l.kuerzel, nachname: l.nachname, vorname: l.vorname,
      stammschulnummer: stamm,
      einsatzstatus,
      pflichtstundensoll: p?.pflichtstundensoll ?? null,
      istTeilzeit: p?.idBeschaeftigungsart != null && !BESCHAEFTIGUNG_VOLLZEIT.has(p.idBeschaeftigungsart),
      stundenGesamt: eigene.reduce((n, e) => n + e.wochenstunden, 0),
      stundenJeSchulnummer,
      abordnungen,
      einheiten: eigene,
      hinweise: lehrerHinweise(stamm, einsatzstatus?.kuerzel ?? null, abordnungen.length > 0, stundenJeSchulnummer, schulnummern),
    }
  })
}

export function lehrerHinweise(
  stamm: string | null,
  einsatzKuerzel: string | null,
  hatAbordnung: boolean,
  stundenJeSchulnummer: Record<string, number>,
  schulnummern: string[],
): string[] {
  const hinweise: string[] = []
  if (!stamm) hinweise.push('Stammschule fehlt')
  else if (!schulnummern.includes(stamm)) hinweise.push(`Stammschule ${stamm} gehört nicht zu den beteiligten Schulnummern`)
  if (einsatzKuerzel === '*' && hatAbordnung) hinweise.push('Einsatzstatus „nur hier tätig“, aber Unterricht an einer anderen Schulnummer')
  if (einsatzKuerzel === 'A' && stamm && !hatAbordnung) hinweise.push('Einsatzstatus „auch an anderen Schulen tätig“, aber kein Unterricht an einer anderen Schulnummer')
  if ((stundenJeSchulnummer[OHNE_ZUORDNUNG] ?? 0) > RUNDUNG) hinweise.push('Unterricht mit Schülern ohne eindeutige Stammschule')
  return hinweise
}

/** Abordnungsmatrix: Stammschule → Einsatz-Schulnummer → { stunden, lehrkraefte } */
export function abordnungsMatrix(zeilen: LehrerZeile[]): Map<string, Map<string, { stunden: number; lehrkraefte: number }>> {
  const matrix = new Map<string, Map<string, { stunden: number; lehrkraefte: number }>>()
  for (const z of zeilen) {
    const stamm = z.stammschulnummer ?? OHNE_ZUORDNUNG
    const zeile = matrix.get(stamm) ?? new Map()
    for (const [sn, h] of Object.entries(z.stundenJeSchulnummer)) {
      if (h <= RUNDUNG) continue
      const zelle = zeile.get(sn) ?? { stunden: 0, lehrkraefte: 0 }
      zelle.stunden += h
      zelle.lehrkraefte++
      zeile.set(sn, zelle)
    }
    matrix.set(stamm, zeile)
  }
  return matrix
}

export function formatStunden(h: number): string {
  return h.toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: 1 })
}
