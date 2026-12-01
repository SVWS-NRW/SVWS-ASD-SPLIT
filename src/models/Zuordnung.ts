/** Eine beteiligte Schulnummer (Vermerkart mit der Schulnummer als Bezeichnung, ADR 0015). */
export interface Stammschule {
  schulnummer: string
  idVermerkart: number
  kuerzel: string | null
  bezeichnung: string | null
  /** 1-basierter Index für die Kennfarbe `--split-schule-N` */
  farbe: number
}

export type ZuordnungsStatus = 'zugeordnet' | 'offen' | 'mehrdeutig'

/** Schlüssel für Schüler ohne eindeutige Stammschule in Zählungen */
export const OHNE_ZUORDNUNG = 'offen'

export type AbschnittArt = 'aktuell' | 'vorabschnitt'

export interface SchuelerZeile {
  id: number
  nachname: string
  vorname: string
  status: number | null
  klasse: string
  jahrgang: string
  abschnitt: AbschnittArt
  schulnummern: string[]
  zuordnung: ZuordnungsStatus
}

export interface Unterrichtseinheit {
  schluessel: string
  art: 'klasse' | 'kurs'
  bezeichnung: string
  fach: string
  lehrerId: number | null
  wochenstunden: number
  schueler: number[]
  /** Anzahl Schüler je Schulnummer; Schüler ohne eindeutige Zuordnung unter OHNE_ZUORDNUNG */
  schuelerJeSchulnummer: Record<string, number>
  /** rechnerische Stunden je Schulnummer (anteilig nach Schülerzahl) */
  stundenJeSchulnummer: Record<string, number>
}

export interface Einsatzstatus {
  id: number
  kuerzel: string
  text: string
}

export interface Abordnung {
  schulnummer: string
  stunden: number
}

export interface LehrerZeile {
  id: number
  kuerzel: string
  nachname: string
  vorname: string
  stammschulnummer: string | null
  einsatzstatus: Einsatzstatus | null
  pflichtstundensoll: number | null
  istTeilzeit: boolean
  stundenGesamt: number
  stundenJeSchulnummer: Record<string, number>
  abordnungen: Abordnung[]
  einheiten: Unterrichtseinheit[]
  hinweise: string[]
}

/** Katalog LehrerEinsatzstatus (ASD) */
export const EINSATZSTATUS: Record<number, Einsatzstatus> = {
  1: { id: 1, kuerzel: 'A', text: 'Stammschule, ganz oder teilweise auch an anderen Schulen tätig' },
  2: { id: 2, kuerzel: 'B', text: 'nicht Stammschule, aber auch hier tätig' },
  3: { id: 3, kuerzel: '*', text: 'Stammschule, nur hier tätig' },
}

/** Katalog LehrerBeschaeftigungsart: alles außer Vollzeit (1) und den Vollzeit-Varianten gilt als Teilzeit */
export const BESCHAEFTIGUNG_VOLLZEIT = new Set([1, 5, 17])
