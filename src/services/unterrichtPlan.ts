// Reine Funktionen zur Aufteilung von Unterricht und Lehrerstunden (ADR 0018/0021).
// Gemischte Unterrichtseinheiten erscheinen in jeder beteiligten Statistik-Datenbank, die Wochenstunden
// einer Lehrkraft werden aber nur einmal vergeben: aufgeteilt in ganzen Stunden.
import type { Satz } from './uebertragungPlan'
import type { AbschnittArt } from '@/models/Zuordnung'

export interface SchuelerUnterricht {
  id: number
  abschnitt: AbschnittArt
  schulnummer: string
  /** Lernabschnitt mit `leistungsdaten` */
  lernabschnitt: Satz
}

/** Stunden einer Lehrkraft in einer Unterrichtseinheit */
export interface Einsatz { lehrerId: number | null; stunden: number }

export interface Einheit {
  schluessel: string
  abschnitt: AbschnittArt
  bezeichnung: string
  /** nur bei Kursen */
  kurs: Satz | null
  /** Lehrkraft des Kurses bzw. des Klassenunterrichts zuerst, dann weitere und Zusatzkräfte */
  einsaetze: Einsatz[]
  schuelerJeSchulnummer: Record<string, number>
}

/** Schlüssel der Einheit, zu der eine Leistung gehört: Kurs bzw. Klasse, Fach, Lehrkraft, Stunden */
export function einheitSchluessel(abschnitt: AbschnittArt, idKlasse: number, l: Satz): string {
  return l.kursID != null ? `${abschnitt}:c:${l.kursID}` : `${abschnitt}:k:${idKlasse}:${l.fachID}:${l.lehrerID ?? '-'}:${l.wochenstunden ?? 0}`
}

export function einheiten(
  schueler: SchuelerUnterricht[],
  kurse: Record<AbschnittArt, Satz[]>,
  bezeichnung: (l: Satz, idKlasse: number) => string,
): Map<string, Einheit> {
  const ergebnis = new Map<string, Einheit>()
  for (const s of schueler) {
    const idKlasse = s.lernabschnitt.klassenID
    for (const l of (s.lernabschnitt.leistungsdaten ?? []) as Satz[]) {
      const schluessel = einheitSchluessel(s.abschnitt, idKlasse, l)
      let e = ergebnis.get(schluessel)
      if (!e) {
        const kurs = l.kursID != null ? kurse[s.abschnitt].find(k => k.id === l.kursID) ?? null : null
        const einsaetze: Einsatz[] = kurs
          ? [
              { lehrerId: kurs.idLehrer ?? null, stunden: kurs.wochenstundenLehrer ?? kurs.wochenstunden ?? 0 },
              ...((kurs.weitereLehrer ?? []) as Satz[]).map(w => ({ lehrerId: w.idLehrer as number, stunden: w.wochenstundenLehrer ?? 0 })),
            ]
          : [{ lehrerId: l.lehrerID ?? null, stunden: l.wochenstunden ?? 0 }]
        if (l.zusatzkraftID != null) einsaetze.push({ lehrerId: l.zusatzkraftID, stunden: l.zusatzkraftWochenstunden ?? 0 })
        e = { schluessel, abschnitt: s.abschnitt, bezeichnung: kurs?.kuerzel ?? bezeichnung(l, idKlasse), kurs, einsaetze, schuelerJeSchulnummer: {} }
        ergebnis.set(schluessel, e)
      }
      e.schuelerJeSchulnummer[s.schulnummer] = (e.schuelerJeSchulnummer[s.schulnummer] ?? 0) + 1
    }
  }
  return ergebnis
}

export const istGemischt = (e: Einheit) => Object.keys(e.schuelerJeSchulnummer).length > 1

/** Aufteilung je Einheit und Einsatz: Schlüssel `einheit|index` → Stunden je Schulnummer */
export type Aufteilung = Map<string, Record<string, number>>

/**
 * Verteilt die Stunden jedes Einsatzes in ganzen Stunden auf die Schulnummern der Einheit, nach dem Anteil
 * der Schüler. Reste werden je Lehrkraft über alle Einheiten ausgeglichen, sodass z. B. einstündige Kurse
 * abwechselnd zählen. Bei einer Stunde erhält eine Datenbank 1, die andere 0.
 *
 * Klassenunterricht (ohne Kurs) lässt sich nicht teilen: Die Lehrerstunden stehen dort in den
 * Leistungsdaten der Schüler, die die vollen Stunden behalten. Er zählt ganz in einer Datenbank.
 */
export function teileStunden(alle: Iterable<Einheit>): Aufteilung {
  const ergebnis: Aufteilung = new Map()
  /** je Lehrkraft und Schulnummer: rechnerischer Anspruch minus zugeteilte Stunden */
  const guthaben = new Map<string, number>()
  for (const e of [...alle].sort((a, b) => a.schluessel.localeCompare(b.schluessel, 'de', { numeric: true }))) {
    const n = e.schuelerJeSchulnummer
    const sn = Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b))
    const gesamt = sn.reduce((summe, s) => summe + n[s], 0)
    e.einsaetze.forEach((einsatz, i) => {
      const konto = (s: string) => `${einsatz.lehrerId}|${s}`
      const zugeteilt: Record<string, number> = Object.fromEntries(sn.map(s => [s, 0]))
      for (const s of sn) guthaben.set(konto(s), (guthaben.get(konto(s)) ?? 0) + einsatz.stunden * n[s] / gesamt)
      const unteilbar = !e.kurs && i === 0
      for (let rest = einsatz.stunden; rest > 1e-9;) {
        const stueck = unteilbar ? rest : Math.min(1, rest)
        rest -= stueck
        const s = sn.reduce((beste, x) => (guthaben.get(konto(x))! > guthaben.get(konto(beste))! + 1e-9 ? x : beste))
        zugeteilt[s] += stueck
        guthaben.set(konto(s), guthaben.get(konto(s))! - stueck)
      }
      ergebnis.set(`${e.schluessel}|${i}`, zugeteilt)
    })
  }
  return ergebnis
}

/** Im aktuellen Abschnitt erteilte Stunden: Lehrkraft → Schulnummer → Stunden */
export function lehrerStunden(alle: Iterable<Einheit>, aufteilung: Aufteilung): Map<number, Record<string, number>> {
  const ergebnis = new Map<number, Record<string, number>>()
  for (const e of alle) {
    if (e.abschnitt !== 'aktuell') continue
    e.einsaetze.forEach((einsatz, i) => {
      if (einsatz.lehrerId == null) return
      const je = ergebnis.get(einsatz.lehrerId) ?? {}
      for (const [sn, h] of Object.entries(aufteilung.get(`${e.schluessel}|${i}`)!)) je[sn] = (je[sn] ?? 0) + h
      ergebnis.set(einsatz.lehrerId, je)
    })
  }
  return ergebnis
}

/**
 * Teilt das Pflichtstundensoll so auf, dass die Summe über alle Datenbanken dem Soll entspricht: jede
 * andere Schulnummer erhält die dort erteilten Stunden, die Stammschule den Rest.
 */
export function teilePflichtstunden(soll: number, stamm: string, stunden: Record<string, number>): Record<string, number> {
  const ergebnis: Record<string, number> = {}
  let rest = soll
  for (const sn of Object.keys(stunden).filter(s => s !== stamm).sort()) {
    ergebnis[sn] = Math.min(stunden[sn], rest)
    rest -= ergebnis[sn]
  }
  ergebnis[stamm] = rest
  return ergebnis
}
