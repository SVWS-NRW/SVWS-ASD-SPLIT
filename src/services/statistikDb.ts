import { isAxiosError, type AxiosInstance } from 'axios'
import { createZugangsClient, getApiClient, getRootClient } from './apiClient'

// ── Einstellungen in der gemeinsamen Datenbank (globale Client-Konfiguration, ADR 0020) ──────

export const CONFIG_APP = 'SVWS-ASD-Split'
export const CONFIG_SCHULNUMMERN = 'schulnummern'
const CONFIG_PFAD = `/client/config/${CONFIG_APP}`

export async function ladeSchulnummernEinstellung(): Promise<string[] | null> {
  const { data } = await getApiClient().get<{ global?: { key: string; value: string }[] }>(CONFIG_PFAD)
  const eintrag = (data.global ?? []).find(e => e.key === CONFIG_SCHULNUMMERN)
  if (!eintrag?.value) return null
  return parseSchulnummern(eintrag.value)
}

export async function speichereSchulnummernEinstellung(schulnummern: string[]): Promise<void> {
  // Der Server erwartet einen JSON-String; ohne stringify würde axios den Text unverändert senden
  await getApiClient().put(`${CONFIG_PFAD}/global/${CONFIG_SCHULNUMMERN}`, JSON.stringify(JSON.stringify(normalisiereSchulnummern(schulnummern))))
}

export function parseSchulnummern(wert: string): string[] {
  try {
    const liste = JSON.parse(wert)
    return Array.isArray(liste) ? normalisiereSchulnummern(liste.map(String)) : []
  } catch {
    return []
  }
}

export function normalisiereSchulnummern(liste: string[]): string[] {
  return [...new Set(liste.map(s => s.trim()).filter(s => istSchulnummer(s)))].sort()
}

export function istSchulnummer(wert: string): boolean {
  return /^\d{6}$/.test(wert.trim())
}

// ── Prüfungen vor dem Anlegen (ADR 0007, Ebene 2; ADR 0017) ─────────────────────────────────

export interface ZielStatus {
  schulnummer: string
  schema: string
  vorhanden: boolean
  /** Anlegen nicht möglich (z. B. Name der gemeinsamen Datenbank) */
  sperre: string | null
}

/** Zielschema je Schulnummer: Name = Schulnummer (ADR 0017) */
export function zielStatus(schulnummern: string[], vorhandeneSchemata: string[], gemeinsamesSchema: string): ZielStatus[] {
  const vorhanden = new Set(vorhandeneSchemata.map(s => s.toLowerCase()))
  return schulnummern.map(sn => ({
    schulnummer: sn,
    schema: sn,
    vorhanden: vorhanden.has(sn.toLowerCase()),
    sperre: sn.toLowerCase() === gemeinsamesSchema.toLowerCase()
      ? 'Das Schema der gemeinsamen Datenbank heißt wie diese Schulnummer und darf nie Ziel sein.'
      : null,
  }))
}

export interface Zugang { benutzer: string; kennwort: string }

/** SVWS-Benutzer, den die Initialisierung ohne Kennwort anlegt */
export const ADMIN_BENUTZER = 'Admin'
const MIN_KENNWORT = 8

export interface Eingaben {
  root: Zugang
  dbBenutzer: Zugang
  dbWiederholung: string
  adminKennwort: string
  adminWiederholung: string
}

/** Fehlermeldungen zu den eingegebenen Zugangsdaten; leer = in Ordnung */
export function pruefeEingaben(e: Eingaben): string[] {
  const fehler: string[] = []
  if (!e.root.benutzer.trim()) fehler.push('Bitte den MariaDB-Root-Benutzer angeben.')
  if (!e.root.kennwort) fehler.push('Bitte das Kennwort des MariaDB-Root-Benutzers angeben.')
  const b = e.dbBenutzer.benutzer.trim()
  if (!b) fehler.push('Bitte einen Datenbank-Benutzer für die Statistik-Datenbank angeben.')
  else if (!/^[A-Za-z0-9_]{1,32}$/.test(b)) fehler.push('Der Datenbank-Benutzer darf nur Buchstaben, Ziffern und _ enthalten (höchstens 32 Zeichen).')
  else if (b.toLowerCase() === 'root') fehler.push('Der Datenbank-Benutzer darf nicht „root“ heißen.')
  if (e.dbBenutzer.kennwort.length < MIN_KENNWORT) fehler.push(`Das Kennwort des Datenbank-Benutzers muss mindestens ${MIN_KENNWORT} Zeichen haben.`)
  if (e.dbBenutzer.kennwort !== e.dbWiederholung) fehler.push('Die beiden Kennwörter des Datenbank-Benutzers stimmen nicht überein.')
  if (e.adminKennwort.length < MIN_KENNWORT) fehler.push(`Das Admin-Kennwort muss mindestens ${MIN_KENNWORT} Zeichen haben.`)
  if (e.adminKennwort !== e.adminWiederholung) fehler.push('Die beiden Admin-Kennwörter stimmen nicht überein.')
  return fehler
}

// ── Anlegen ───────────────────────────────────────────────────────────────────

export async function ladeSchemaNamen(): Promise<string[]> {
  const { data } = await getRootClient().get<{ name: string | null }[]>('/config/db/schemata')
  return data.map(s => s.name ?? '').filter(Boolean)
}

export type SchrittStatus = 'offen' | 'laeuft' | 'ok' | 'fehler'
export interface Schritt { titel: string; status: SchrittStatus; meldung?: string }

export const ANLEGE_SCHRITTE = [
  'Zugänge prüfen (MariaDB-Root und Datenbank-Benutzer)',
  'Schema anlegen (MariaDB-Root)',
  `Mit der Schulnummer initialisieren (${ADMIN_BENUTZER} ohne Kennwort)`,
  `Kennwort des SVWS-Benutzers ${ADMIN_BENUTZER} setzen`,
  'Anmeldung mit dem neuen Admin-Kennwort prüfen',
] as const

/**
 * Legt die Statistik-Datenbank in einem Durchgang an (ADR 0017/0020): Zugänge prüfen, Schema anlegen,
 * initialisieren, Admin-Kennwort setzen, Anmeldung prüfen. Nur für noch nicht vorhandene Schemata.
 * Die Zugangsdaten leben nur in den Einmal-Clients dieses Aufrufs.
 * `onSchritt` meldet den Fortschritt je Schritt (Index in ANLEGE_SCHRITTE).
 */
export async function legeStatistikDatenbankAn(
  baseUrl: string,
  ziel: ZielStatus,
  eingaben: Pick<Eingaben, 'root' | 'dbBenutzer' | 'adminKennwort'>,
  onSchritt: (index: number, status: SchrittStatus, meldung?: string) => void,
): Promise<boolean> {
  if (ziel.sperre) throw new Error(ziel.sperre)
  if (ziel.vorhanden) throw new Error(`Das Schema ${ziel.schema} ist bereits vorhanden.`)
  const schema = encodeURIComponent(ziel.schema)
  const { root, dbBenutzer: db } = eingaben
  const rootClient = createZugangsClient(baseUrl, root.benutzer.trim(), root.kennwort)
  // Die Initialisierung legt den SVWS-Benutzer Admin ohne Kennwort an
  const adminOhne = createZugangsClient(baseUrl, ADMIN_BENUTZER, '')
  const adminMit = createZugangsClient(baseUrl, ADMIN_BENUTZER, eingaben.adminKennwort)
  let dbBenutzerVorhanden = false

  const schritte: (() => Promise<string>)[] = [
    // 0. Zugänge prüfen, bevor etwas angelegt wird
    async () => {
      const ergebnis = await pruefeZugaengeAmServer(rootClient, root, db)
      dbBenutzerVorhanden = ergebnis.dbBenutzerVorhanden
      return ergebnis.meldung
    },
    // 1. Schema anlegen
    async () => {
      await rootClient.post(`/api/schema/root/create/${schema}`, { user: db.benutzer.trim(), password: db.kennwort })
      return `Schema ${ziel.schema} angelegt, Datenbank-Benutzer ${db.benutzer.trim()} ${dbBenutzerVorhanden ? 'berechtigt' : 'neu angelegt'}`
    },
    // 2. Direkt danach initialisieren
    async () => {
      await adminOhne.post(`/db/${schema}/schule/init/${ziel.schulnummer}`)
      return `mit Schulnummer ${ziel.schulnummer} initialisiert`
    },
    // 3. Admin-Kennwort setzen
    async () => {
      const { data } = await adminOhne.get<{ id: number; name: string | null }[]>(`/db/${schema}/benutzer`)
      const admin = data.find(b => (b.name ?? '').toLowerCase() === ADMIN_BENUTZER.toLowerCase())
      if (!admin) throw new Error(`Der SVWS-Benutzer ${ADMIN_BENUTZER} wurde in der neuen Datenbank nicht gefunden.`)
      // Der Server erwartet einen JSON-String
      await adminOhne.post(`/db/${schema}/benutzer/${admin.id}/password`, JSON.stringify(eingaben.adminKennwort))
      return `Kennwort für ${ADMIN_BENUTZER} gesetzt`
    },
    // 4. Anmeldung mit dem neuen Kennwort prüfen
    async () => {
      const { data } = await adminMit.get(`/db/${schema}/schule/stammdaten`)
      if (String(data?.schulNr) !== ziel.schulnummer) throw new Error(`Die neue Datenbank meldet Schulnummer ${data?.schulNr}.`)
      return [data.bezeichnung1, data.bezeichnung2].filter(Boolean).join(' ') || `Schulnummer ${data.schulNr}`
    },
  ]

  for (const [i, schritt] of schritte.entries()) {
    onSchritt(i, 'laeuft')
    try {
      onSchritt(i, 'ok', await schritt())
    } catch (e) {
      onSchritt(i, 'fehler', fehlertext(e, i))
      return false
    }
  }
  return true
}

/**
 * Prüft vor dem Anlegen am Server (alle Aufrufe mit Root-Rechten):
 * Root-Zugang und -Rechte, ob der Datenbank-Benutzer schon existiert und ggf. sein Kennwort.
 * Wirft bei falschen Angaben einen Fehler mit verständlicher Meldung.
 */
export async function pruefeZugaengeAmServer(
  rootClient: AxiosInstance,
  root: Zugang,
  db: Zugang,
): Promise<{ dbBenutzerVorhanden: boolean; meldung: string }> {
  const rootOk = await rootClient.post<boolean>('/api/schema/root/user/checkrootprivs', { user: root.benutzer.trim(), password: root.kennwort })
  if (rootOk.data !== true) throw new Error(`Der Benutzer ${root.benutzer.trim()} hat keine Root-Rechte (SUPER, CREATE USER, GRANT OPTION) oder das Kennwort ist falsch.`)
  const benutzer = db.benutzer.trim()
  const vorhanden = (await rootClient.get<boolean>(`/api/schema/root/user/${encodeURIComponent(benutzer)}/exists`)).data === true
  if (vorhanden) {
    const pwOk = await rootClient.post<boolean>('/api/schema/root/user/checkpwd', { user: benutzer, password: db.kennwort })
    if (pwOk.data !== true) throw new Error(`Den Datenbank-Benutzer ${benutzer} gibt es bereits, das eingegebene Kennwort passt aber nicht. Bitte sein bisheriges Kennwort eingeben oder einen anderen Benutzernamen wählen.`)
  }
  return {
    dbBenutzerVorhanden: vorhanden,
    meldung: `Root-Zugang in Ordnung; Datenbank-Benutzer ${benutzer} ${vorhanden ? 'existiert bereits, Kennwort stimmt' : 'wird neu angelegt'}`,
  }
}

/** Verständliche Meldung ohne Zugangsdaten (ADR 0008/0010) */
export function fehlertext(e: unknown, schritt: number): string {
  if (isAxiosError(e)) {
    const status = e.response?.status
    const server = typeof e.response?.data === 'string' ? e.response.data
      : typeof e.response?.data?.message === 'string' ? e.response.data.message : ''
    if (status === 401 || status === 403) {
      if (schritt <= 1) return 'Der MariaDB-Root-Zugang wurde abgelehnt. Bitte Benutzer und Kennwort prüfen.'
      if (schritt === 4) return 'Die Anmeldung mit dem neuen Admin-Kennwort wurde abgelehnt.'
      return `Die Anmeldung als ${ADMIN_BENUTZER} ohne Kennwort an der neuen Datenbank wurde abgelehnt${server ? ` (${server.slice(0, 200)})` : ''}.`
    }
    if (status === 409) return `Konflikt: ${server || 'Schema oder Benutzer existiert bereits.'}`
    if (status) return `Der Server meldet HTTP ${status}${server ? `: ${server.slice(0, 300)}` : '.'}`
    return 'Der SVWS-Server ist nicht erreichbar.'
  }
  return e instanceof Error ? e.message : String(e)
}
