#!/usr/bin/env node
// Testdaten: Personalabschnittsdaten der Lehrkräfte im aktuellen Abschnitt (ADR 0018).
//
// • Stammschule (Feld stammschulnummer) nach dem Unterricht: Wer überwiegend in Jg. 01–04 unterrichtet,
//   gehört zur Primarstufe (190860), sonst zur Gesamtschule (184883). Jahrgangsübergreifende Kurse
//   zählen anteilig nach ihren Jahrgängen. Lehrkräfte ohne Unterricht werden so verteilt, dass die
//   Primarstufe ZIEL_PRIMAR Lehrkräfte hat.
// • Einsatzstatus: A („Stammschule, ganz oder teilweise auch an anderen Schulen tätig“), wenn die
//   Lehrkraft auch an der anderen Schulnummer unterrichtet, sonst * („Stammschule, nur hier tätig“).
// • Rechtsverhältnis überwiegend Beamte auf Lebenszeit; Teilzeit in der Primarstufe häufiger.
// • Pflichtstundensoll Vollzeit: Primarstufe 28, Gesamtschule 25,5; Teilzeit anteilig darunter.
// • Lehrkräfte in AUSGENOMMEN (von Hand gepflegt) bleiben unverändert.
//
// Aufruf (Verbindungsdaten aus .env):
//   node scripts/testdaten-lehrer.mjs --dry-run   # nur anzeigen
//   node scripts/testdaten-lehrer.mjs             # setzen
//
// Wiederholbar: Es werden nur abweichende Felder geändert; Zufall mit festem Startwert je Lehrkraft.

import { api, fail, schema } from './lib/svwsApi.mjs'
import { PRIMARSTUFE, SEKUNDARSTUFE } from './lib/stammschule.mjs'
import { unterrichtJeLehrkraft } from './lib/unterricht.mjs'

const AUSGENOMMEN = new Set([92]) // ALTH: Personaldaten von Hand eingetragen
const ZIEL_PRIMAR = 80
const PFLICHTSTUNDEN = { [PRIMARSTUFE]: 28, [SEKUNDARSTUFE]: 25.5 }
const TEILZEIT_ANTEIL = { [PRIMARSTUFE]: 0.4, [SEKUNDARSTUFE]: 0.25 }
const TEILZEIT_FAKTOREN = [0.5, 0.6, 0.75, 0.8]
// Katalog-IDs (LehrerRechtsverhaeltnis, LehrerBeschaeftigungsart, LehrerEinsatzstatus)
const RECHTSVERHAELTNIS = [
  { id: 3, kuerzel: 'L', anteil: 0.8 },  // Beamte auf Lebenszeit
  { id: 2, kuerzel: 'P', anteil: 0.07 }, // Beamte auf Probe
  { id: 4, kuerzel: 'U', anteil: 0.09 }, // Angestellte, unbefristet (TVL)
  { id: 5, kuerzel: 'B', anteil: 0.04 }, // Angestellte, befristet (TVL)
]
const VOLLZEIT = 1
const TEILZEIT = 2
const EINSATZ_AUCH_ANDERE = 1 // A
const EINSATZ_NUR_HIER = 3    // *

const dryRun = process.argv.slice(2).includes('--dry-run')

function zufall(id, salz) {
  let t = (id * 2654435761 + salz * 40503) >>> 0
  t = Math.imul(t ^ (t >>> 15), 1 | t)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// ── Unterrichtsstunden je Lehrkraft und Stufe ────────────────────────────────

const stammdaten = await api('GET', '/schule/stammdaten')
const abschnittId = stammdaten.idSchuljahresabschnitt
console.log(`Schema ${schema}: Abschnitt-ID ${abschnittId}${dryRun ? '  [Probelauf]' : ''}`)

const unterricht = await unterrichtJeLehrkraft(abschnittId)
const primar = new Map([...unterricht].map(([id, u]) => [id, u.primar]))
const sek = new Map([...unterricht].map(([id, u]) => [id, u.sek]))

// ── Plan ─────────────────────────────────────────────────────────────────────

const lehrer = (await api('GET', '/lehrer')).sort((a, b) => a.id - b.id)
const stamm = new Map()
const ohneUnterricht = []
for (const l of lehrer) {
  const p = primar.get(l.id) ?? 0
  const s = sek.get(l.id) ?? 0
  if (p + s === 0) ohneUnterricht.push(l.id)
  else stamm.set(l.id, p > s ? PRIMARSTUFE : SEKUNDARSTUFE)
}
let anzahlPrimar = [...stamm.values()].filter(sn => sn === PRIMARSTUFE).length
for (const id of ohneUnterricht) {
  stamm.set(id, anzahlPrimar < ZIEL_PRIMAR ? PRIMARSTUFE : SEKUNDARSTUFE)
  if (stamm.get(id) === PRIMARSTUFE) anzahlPrimar++
}

function rechtsverhaeltnis(id) {
  let r = zufall(id, 1)
  for (const rv of RECHTSVERHAELTNIS) { if ((r -= rv.anteil) < 0) return rv.id }
  return RECHTSVERHAELTNIS[0].id
}

const plan = new Map()
for (const l of lehrer) {
  if (AUSGENOMMEN.has(l.id)) continue
  const sn = stamm.get(l.id)
  const teilzeit = zufall(l.id, 2) < TEILZEIT_ANTEIL[sn]
  const faktor = teilzeit ? TEILZEIT_FAKTOREN[Math.floor(zufall(l.id, 3) * TEILZEIT_FAKTOREN.length)] : 1
  const andere = sn === PRIMARSTUFE ? sek.get(l.id) ?? 0 : primar.get(l.id) ?? 0
  plan.set(l.id, {
    stammschulnummer: sn,
    pflichtstundensoll: Math.round(PFLICHTSTUNDEN[sn] * faktor * 2) / 2, // auf halbe Stunden
    idRechtsverhaeltnis: rechtsverhaeltnis(l.id),
    idBeschaeftigungsart: teilzeit ? TEILZEIT : VOLLZEIT,
    idEinsatzstatus: andere > 0 ? EINSATZ_AUCH_ANDERE : EINSATZ_NUR_HIER,
  })
}

// ── Abgleich ─────────────────────────────────────────────────────────────────

let geaendert = 0
let aktuell = 0
const fehler = []
for (const [id, soll] of plan) {
  try {
    const pd = await api('GET', `/lehrer/${id}/personaldaten`)
    const ad = (pd.abschnittsdaten ?? []).find(a => a.idSchuljahresabschnitt === abschnittId)
    if (!ad) throw new Error('keine Personalabschnittsdaten im aktuellen Abschnitt')
    const patch = Object.fromEntries(Object.entries(soll).filter(([feld, wert]) => ad[feld] !== wert))
    if (Object.keys(patch).length === 0) { aktuell++; continue }
    if (!dryRun) await api('PATCH', `/lehrer/personalabschnittsdaten/${ad.id}`, patch)
    geaendert++
  } catch (e) {
    fehler.push(`Lehrkraft ${id}: ${e.message}`)
  }
}

// ── Übersicht ────────────────────────────────────────────────────────────────

const lehrerKuerzel = new Map(lehrer.map(l => [l.id, l.kuerzel]))
for (const sn of [PRIMARSTUFE, SEKUNDARSTUFE]) {
  const liste = [...plan].filter(([, p]) => p.stammschulnummer === sn).map(([, p]) => p)
  const anzahl = (f, w) => liste.filter(p => p[f] === w).length
  console.log(`${sn}: ${liste.length} Lehrkräfte – Vollzeit ${anzahl('idBeschaeftigungsart', VOLLZEIT)}, Teilzeit ${anzahl('idBeschaeftigungsart', TEILZEIT)}; ` +
    `${RECHTSVERHAELTNIS.map(rv => `${rv.kuerzel} ${anzahl('idRechtsverhaeltnis', rv.id)}`).join(', ')}; Einsatzstatus A ${anzahl('idEinsatzstatus', EINSATZ_AUCH_ANDERE)}`)
}
const wechsler = [...plan].filter(([, p]) => p.idEinsatzstatus === EINSATZ_AUCH_ANDERE).map(([id]) => lehrerKuerzel.get(id))
console.log(`Auch an der anderen Schulnummer tätig (${wechsler.length}): ${wechsler.join(', ')}`)
console.log(`Ausgenommen: ${[...AUSGENOMMEN].map(id => lehrerKuerzel.get(id)).join(', ')}`)
console.log(`\nPersonalabschnittsdaten ${dryRun ? 'zu ändern' : 'geändert'}: ${geaendert}, aktuell: ${aktuell}`)
if (fehler.length > 0) {
  console.log(`\n⚠ ${fehler.length} Fehler:`)
  for (const f of fehler.slice(0, 10)) console.log(`  ${f}`)
}
if (fehler.length > 0) fail('Nicht alle Lehrkräfte konnten bearbeitet werden.')
