// Reine Funktionen der Datenübertragung (ADR 0021): Wer und was gehört in welche Statistik-Datenbank?
import { schuelerZeilen, type KlasseRoh } from './zuordnung'
import type { AbschnittArt, SchuelerZeile } from '@/models/Zuordnung'

/** Datensatz der SVWS-API mit den Feldern, die ASD-Split unverändert weiterreicht */
export type Satz = Record<string, any>

export interface KlasseQuelle extends KlasseRoh {
  idJahrgang: number | null
  klassenLeitungen: number[]
  /** vollständiger Datensatz der gemeinsamen Datenbank */
  roh: Satz
}

export interface LehrerQuelle {
  id: number
  kuerzel: string
  stammdaten: Satz
  personaldaten: Satz
  unterrichtsfaecher: Satz[]
}

export interface KlasseZiel { quelle: KlasseQuelle; abschnitt: AbschnittArt }

export interface SchuelerPlan {
  /** Schüler dieser Schulnummer */
  schueler: SchuelerZeile[]
  /** ohne oder mit mehrdeutiger Stammschule: nur nach Bestätigung auslassen (ADR 0015) */
  ausgelassen: SchuelerZeile[]
  /** Klassen, in denen mindestens ein Schüler dieser Schulnummer ist */
  klassen: KlasseZiel[]
}

/** Schüler und Klassen für eine Schulnummer. Im Vorabschnitt nur Abschluss- und Abgangsschüler (ADR 0016). */
export function planeSchueler(
  schulnummer: string,
  klassenAktuell: KlasseQuelle[],
  klassenVorab: KlasseQuelle[],
  vermerke: Map<number, Set<string>>,
): SchuelerPlan {
  const zeilen = [
    ...schuelerZeilen(klassenAktuell, 'aktuell', vermerke),
    ...schuelerZeilen(klassenVorab, 'vorabschnitt', vermerke),
  ]
  const schueler = zeilen.filter(z => z.zuordnung === 'zugeordnet' && z.schulnummern[0] === schulnummer)
  const ids = (art: AbschnittArt) => new Set(schueler.filter(s => s.abschnitt === art).map(s => s.id))
  const klassenMit = (klassen: KlasseQuelle[], art: AbschnittArt) => {
    const gesucht = ids(art)
    return klassen.filter(k => k.schueler.some(s => gesucht.has(s.id))).map(quelle => ({ quelle, abschnitt: art }))
  }
  return {
    schueler,
    ausgelassen: zeilen.filter(z => z.zuordnung !== 'zugeordnet'),
    klassen: [...klassenMit(klassenVorab, 'vorabschnitt'), ...klassenMit(klassenAktuell, 'aktuell')],
  }
}

export interface LehrerPlan {
  quelle: LehrerQuelle
  /** Stammschule ist die Schulnummer des Ziels */
  istStammschule: boolean
}

/** Personalabschnittsdaten der gemeinsamen Datenbank im Abschnitt */
export function abschnittsdaten(l: LehrerQuelle, idAbschnitt: number): Satz | null {
  return (l.personaldaten.abschnittsdaten ?? []).find((a: Satz) => a.idSchuljahresabschnitt === idAbschnitt) ?? null
}

const EINSATZ_AUCH_AN_ANDEREN = 1

/**
 * Lehrkräfte eines Ziels: eigene Stammschule, „auch an anderen Schulen tätig“ (Einsatzstatus A) oder dort
 * gebraucht (`benoetigt`: Klassenleitung oder Unterricht).
 */
export function planeLehrer(schulnummer: string, lehrer: LehrerQuelle[], benoetigt: Set<number>, idAbschnitt: number): LehrerPlan[] {
  return lehrer.flatMap(quelle => {
    const a = abschnittsdaten(quelle, idAbschnitt)
    const stamm = String(a?.stammschulnummer ?? '').trim()
    const istStammschule = stamm === schulnummer
    if (!istStammschule && a?.idEinsatzstatus !== EINSATZ_AUCH_AN_ANDEREN && !benoetigt.has(quelle.id)) return []
    return [{ quelle, istStammschule }]
  })
}

/** Nur die genannten Felder, ohne leere Werte (der Server lehnt manche `null` ab) */
export function felder(quelle: Satz, namen: readonly string[]): Satz {
  return Object.fromEntries(namen.map(n => [n, quelle[n]]).filter(([, w]) => w !== null && w !== undefined && w !== ''))
}

/** Katalog-ID der gemeinsamen Datenbank → ID im Ziel über einen fachlichen Schlüssel; fehlende Einträge */
export function katalogAbgleich(quelle: Satz[], ziel: Satz[], schluessel: (e: Satz) => string) {
  const imZiel = new Map(ziel.map(e => [schluessel(e), e.id as number]))
  const ids = new Map<number, number>()
  const fehlend: Satz[] = []
  for (const e of quelle) {
    const id = imZiel.get(schluessel(e))
    if (id != null) ids.set(e.id, id)
    else fehlend.push(e)
  }
  return { ids, fehlend }
}
