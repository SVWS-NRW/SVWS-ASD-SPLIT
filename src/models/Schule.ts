export interface SvwsSchuljahresabschnitt {
  id: number
  schuljahr: number
  abschnitt: number
  idVorigerAbschnitt: number | null
}

/** Auszug aus `GET /db/{schema}/schule/stammdaten` (Schema `SchuleStammdaten`). */
export interface Schulstammdaten {
  schulNr: number
  schulform: string
  bezeichnung: string
  idSchuljahresabschnitt: number
  abschnitte: SvwsSchuljahresabschnitt[]
}

export interface Schuljahresabschnitt {
  id: number
  schuljahr: number
  abschnitt: number
  bezeichnung: string
  istAktuell: boolean
  idVorigerAbschnitt: number | null
}
