#!/usr/bin/env node
// Testdaten: Lehrämter mit Lehrbefähigungen und Unterrichtsfächer der Lehrkräfte.
// Voraussetzung: scripts/testdaten-lehrer.mjs (Stammschule in den Personalabschnittsdaten).
//
// Lehramt (Katalog LehrerLehramt):
//   • Unterricht in Primarstufe und Sek I             → 19 Sekundarstufe I und die Primarstufe
//   • Stammschule Primarstufe (190860)                → 04 Grundschule, vor 1975 geboren: 00 Primarstufe
//   • Stammschule Gesamtschule (184883)               → 17 Haupt-, Real- und Gesamtschule oder
//                                                       27 Gymnasium und Gesamtschule;
//                                                       vor 1975 geboren: 20 Sekundarstufe I oder 27
//   • Angestellte, befristet                          → 96 Qualifikation ohne 2. Staatsprüfung
//   Anerkennung: Zweite Staatsprüfung (bei 96: ohne).
// Lehrbefähigungen: 2 (gelegentlich 3) je Lehramt – zuerst die unterrichteten Fächer, dann passend
//   zur Stufe ergänzt. Anerkennung: LABG/OVP (bei 96: Unterrichtserlaubnis).
// Unterrichtsfächer: Fächer der Schule, die die Lehrkraft unterrichtet oder für die sie eine
//   Lehrbefähigung hat (BI/CH/PH → NW, GE/EK/PK → GL). Sek I, wenn die Lehrkraft dort arbeitet.
//
// Aufruf (Verbindungsdaten aus .env):
//   node scripts/testdaten-lehrer-qualifikation.mjs --dry-run   # nur anzeigen
//   node scripts/testdaten-lehrer-qualifikation.mjs             # anlegen
//
// Wiederholbar: Lehrkräfte mit vorhandenem Lehramt bleiben dabei unberührt; fehlende
// Unterrichtsfächer werden ergänzt. Zufall mit festem Startwert je Lehrkraft.

import { api, fail, schema } from './lib/svwsApi.mjs'
import { PRIMARSTUFE, SEKUNDARSTUFE } from './lib/stammschule.mjs'
import { unterrichtJeLehrkraft } from './lib/unterricht.mjs'

// Katalog LehrerLehramt (ID, Kürzel)
const LEHRAMT = {
  PRIMARSTUFE: { id: 82, kuerzel: '00' },
  GRUNDSCHULE: { id: 123, kuerzel: '04' },
  SEK1_PRIMAR: { id: 93, kuerzel: '19' },
  SEK1: { id: 94, kuerzel: '20' },
  HRGE: { id: 124, kuerzel: '17' },
  GYGE: { id: 98, kuerzel: '27' },
  OHNE_STAATSPRUEFUNG: { id: 118, kuerzel: '96' },
}
const LEHRAMT_ANERKENNUNG = { STAATSPRUEFUNG: 1, OHNE: 5 }
const LEHRBEF_ANERKENNUNG = { LABG: 1, UNTERRICHTSERLAUBNIS: 2 }
// Katalog LehrerLehrbefaehigung: Kürzel → ID
const LEHRBEFAEHIGUNG = { AL: 175, BI: 180, CH: 183, D: 185, E: 186, EK: 187, ER: 189, GE: 193, KR: 208, KU: 210, M: 216, MU: 219, PH: 226, PK: 228, SP: 242, SU: 244, NW: 281 }
const POOL_PRIMAR = ['D', 'M', 'SU', 'E', 'SP', 'KU', 'MU', 'KR', 'ER']
const POOL_SEK = ['D', 'M', 'E', 'BI', 'CH', 'PH', 'GE', 'EK', 'PK', 'SP', 'KU', 'MU', 'AL', 'KR', 'ER']
// Schulfach → Lehrbefähigung und zurück
const FACH_ZU_LEHRBEF = { GL: ['GE', 'EK', 'PK'], NW: ['BI', 'CH', 'PH'] }
const LEHRBEF_ZU_FACH = { BI: 'NW', CH: 'NW', PH: 'NW', GE: 'GL', EK: 'GL', PK: 'GL' }
const RV_ANGESTELLT_BEFRISTET = 5
const GEBURTSJAHR_ALTES_LEHRAMT = 1975

const dryRun = process.argv.slice(2).includes('--dry-run')

function zufall(id, salz) {
  let t = (id * 2654435761 + salz * 40503) >>> 0
  t = Math.imul(t ^ (t >>> 15), 1 | t)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// ── Daten laden ──────────────────────────────────────────────────────────────

const stammdaten = await api('GET', '/schule/stammdaten')
const abschnittId = stammdaten.idSchuljahresabschnitt
console.log(`Schema ${schema}: Abschnitt-ID ${abschnittId}${dryRun ? '  [Probelauf]' : ''}`)

const unterricht = await unterrichtJeLehrkraft(abschnittId)
const schulfach = new Map((await api('GET', '/faecher')).map(f => [f.kuerzel, f.id]))
const lehrer = (await api('GET', '/lehrer')).sort((a, b) => a.id - b.id)

// ── Plan und Abgleich je Lehrkraft ───────────────────────────────────────────

const zaehler = { lehramt: 0, lehrbefaehigung: 0, unterrichtsfach: 0, lehramtVorhanden: 0 }
const verteilung = new Map()
const fehler = []

for (const l of lehrer) {
  try {
    const pd = await api('GET', `/lehrer/${l.id}/personaldaten`)
    const ad = (pd.abschnittsdaten ?? []).find(a => a.idSchuljahresabschnitt === abschnittId)
    const sn = ad?.stammschulnummer
    if (sn !== PRIMARSTUFE && sn !== SEKUNDARSTUFE) throw new Error(`Stammschule fehlt (${sn}) – zuerst testdaten-lehrer.mjs`)
    const stamm = await api('GET', `/lehrer/${l.id}/stammdaten`)
    const geburtsjahr = Number.parseInt(stamm.geburtsdatum?.slice(0, 4) ?? '1985', 10)
    const u = unterricht.get(l.id) ?? { primar: 0, sek: 0, faecher: new Map() }
    const beideStufen = u.primar > 0 && u.sek > 0
    const alt = geburtsjahr < GEBURTSJAHR_ALTES_LEHRAMT

    // Lehramt
    let lehramt
    if (ad.idRechtsverhaeltnis === RV_ANGESTELLT_BEFRISTET) lehramt = LEHRAMT.OHNE_STAATSPRUEFUNG
    else if (beideStufen) lehramt = LEHRAMT.SEK1_PRIMAR
    else if (sn === PRIMARSTUFE) lehramt = alt ? LEHRAMT.PRIMARSTUFE : LEHRAMT.GRUNDSCHULE
    else lehramt = zufall(l.id, 11) < 0.35 ? LEHRAMT.GYGE : (alt ? LEHRAMT.SEK1 : LEHRAMT.HRGE)
    const ohnePruefung = lehramt === LEHRAMT.OHNE_STAATSPRUEFUNG
    verteilung.set(lehramt.kuerzel, (verteilung.get(lehramt.kuerzel) ?? 0) + 1)

    // Lehrbefähigungen: unterrichtete Fächer nach Stunden, dann aus dem Pool der Stufe
    const anzahl = zufall(l.id, 12) < 0.15 ? 3 : 2
    const befaehigungen = []
    for (const [fach] of [...u.faecher].sort((a, b) => b[1] - a[1])) {
      const kandidaten = FACH_ZU_LEHRBEF[fach] ?? [fach]
      const lb = kandidaten[Math.floor(zufall(l.id, 13) * kandidaten.length)]
      if (LEHRBEFAEHIGUNG[lb] && !befaehigungen.includes(lb)) befaehigungen.push(lb)
    }
    const pool = sn === PRIMARSTUFE && !beideStufen ? POOL_PRIMAR : POOL_SEK
    for (let i = 0; befaehigungen.length < anzahl && i < 50; i++) {
      const lb = pool[Math.floor(zufall(l.id, 20 + i) * pool.length)]
      if (!befaehigungen.includes(lb)) befaehigungen.push(lb)
    }
    befaehigungen.splice(Math.max(anzahl, 0))

    if ((pd.lehraemter ?? []).length > 0) {
      zaehler.lehramtVorhanden++
    } else {
      zaehler.lehramt++
      zaehler.lehrbefaehigung += befaehigungen.length
      if (!dryRun) {
        const la = await api('POST', '/lehrer/personaldaten/lehramt', {
          idLehrer: l.id,
          idKatalogLehramt: lehramt.id,
          idAnerkennungsgrund: ohnePruefung ? LEHRAMT_ANERKENNUNG.OHNE : LEHRAMT_ANERKENNUNG.STAATSPRUEFUNG,
        })
        for (const lb of befaehigungen) {
          await api('POST', '/lehrer/personaldaten/lehramt/lehrbefaehigung', {
            idLehramt: la.id,
            idLehrbefaehigung: LEHRBEFAEHIGUNG[lb],
            idAnerkennungsgrund: ohnePruefung ? LEHRBEF_ANERKENNUNG.UNTERRICHTSERLAUBNIS : LEHRBEF_ANERKENNUNG.LABG,
          })
        }
      }
    }

    // Unterrichtsfächer: unterrichtete Fächer + Fächer der Lehrbefähigungen, soweit an der Schule vorhanden
    const faecher = new Set(u.faecher.keys())
    for (const lb of befaehigungen) faecher.add(LEHRBEF_ZU_FACH[lb] ?? lb)
    const istSek1 = u.sek > 0 || sn === SEKUNDARSTUFE
    const vorhanden = new Set((await api('GET', `/lehrer/${l.id}/personaldaten/unterrichtsfach`)).map(f => f.idFach))
    for (const f of [...faecher].sort()) {
      const idFach = schulfach.get(f)
      if (idFach == null || vorhanden.has(idFach)) continue
      zaehler.unterrichtsfach++
      if (!dryRun) await api('POST', '/lehrer/personaldaten/unterrichtsfach', { idLehrer: l.id, idFach, istSek1, istSek2: false })
    }
  } catch (e) {
    fehler.push(`Lehrkraft ${l.id} ${l.kuerzel}: ${e.message}`)
  }
}

// ── Übersicht ────────────────────────────────────────────────────────────────

console.log(`Lehrämter (Kürzel: Anzahl): ${[...verteilung].sort().map(([k, n]) => `${k}: ${n}`).join(', ')}`)
console.log(`${dryRun ? 'Anzulegen' : 'Angelegt'}: ${zaehler.lehramt} Lehrämter, ${zaehler.lehrbefaehigung} Lehrbefähigungen, ${zaehler.unterrichtsfach} Unterrichtsfächer; Lehramt schon vorhanden: ${zaehler.lehramtVorhanden}`)
if (fehler.length > 0) {
  console.log(`\n⚠ ${fehler.length} Fehler:`)
  for (const f of fehler.slice(0, 10)) console.log(`  ${f}`)
  fail('Nicht alle Lehrkräfte konnten bearbeitet werden.')
}
