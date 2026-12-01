#!/usr/bin/env node
// Testdaten für Abschlussschüler im Vorabschnitt (ADR 0016): legt den Schuljahresabschnitt 2025/2
// an (falls er fehlt), dort die Klassen 10a–10c und ca. 80 Schüler mit Status 8 (Abschluss) und
// Lernabschnitt in Jahrgang 10. Vergibt außerdem die Stammschul-Vermerke (ADR 0015).
//
// Aufruf (Verbindungsdaten aus .env):
//   node scripts/testdaten-abschluss.mjs --dry-run     # nur anzeigen
//   node scripts/testdaten-abschluss.mjs               # anlegen
//   node scripts/testdaten-abschluss.mjs --anzahl 80 --schulnummern 184883,190860
//
// Achtung: Ein angelegter Schuljahresabschnitt lässt sich nicht wieder löschen.
// Wiederholbar: Vorhandene Abschnitte, Klassen und Abschlussschüler werden mitgezählt, es wird nur
// aufgefüllt.

import { api, fail, schema } from './lib/svwsApi.mjs'

const SCHULJAHR = 2025
const HALBJAHR = 2
const JAHRGANG = '10'
const STATUS_ABSCHLUSS = 8
const AUFNAHMEDATUM = '2016-08-01' // Einschulung Jg. 01 im Schuljahr 2016/17 → Jg. 10 in 2025/26

const NACHNAMEN = ['Albers', 'Bergmann', 'Brinkmann', 'Dietrich', 'Ebert', 'Engel', 'Fischer', 'Franke',
  'Graf', 'Hahn', 'Hartmann', 'Heinrich', 'Hoffmann', 'Jansen', 'Kaiser', 'Keller', 'Klein', 'Koch',
  'Krause', 'Kuhn', 'Lange', 'Lehmann', 'Lorenz', 'Ludwig', 'Marx', 'Meyer', 'Möller', 'Neumann',
  'Otto', 'Peters', 'Pohl', 'Richter', 'Roth', 'Sauer', 'Schmitt', 'Schulte', 'Schwarz', 'Seidel',
  'Sommer', 'Stein', 'Thiel', 'Vogel', 'Voigt', 'Walter', 'Weber', 'Winkler', 'Wolf', 'Ziegler',
  'Yilmaz', 'Kaya', 'Demir', 'Nowak', 'Kowalski', 'Rossi', 'Popescu', 'Hadžić']
const VORNAMEN_M = ['Ben', 'Elias', 'Felix', 'Finn', 'Henry', 'Jonas', 'Leon', 'Luca', 'Mats', 'Noah',
  'Paul', 'Theo', 'Tim', 'Yusuf', 'Emir', 'Mika', 'Ole', 'Jannik', 'Moritz', 'Nils']
const VORNAMEN_W = ['Alina', 'Clara', 'Emilia', 'Emma', 'Hanna', 'Ida', 'Lea', 'Lina', 'Marie', 'Mia',
  'Nele', 'Paula', 'Sophie', 'Zoe', 'Elif', 'Amira', 'Frieda', 'Greta', 'Jule', 'Merle']

// ── Parameter ────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
function option(name, fallback) {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] ?? '' : fallback
}
const anzahl = Number(option('--anzahl', '80'))
if (!Number.isInteger(anzahl) || anzahl < 1) fail('--anzahl erwartet eine positive ganze Zahl')
const schulnummern = option('--schulnummern', '184883,190860').split(',').map(s => s.trim()).filter(Boolean)
if (schulnummern.length < 2 || schulnummern.some(s => !/^\d{6}$/.test(s))) {
  fail('--schulnummern erwartet mindestens zwei 6-stellige Schulnummern, z. B. 184883,190860')
}

// Fester Zufall, damit wiederholte Läufe dieselben Namen erzeugen
let seed = 20252
function zufall() {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const waehle = liste => liste[Math.floor(zufall() * liste.length)]

// ── 1. Schuljahresabschnitt 2025/2 ───────────────────────────────────────────

let stammdaten = await api('GET', '/schule/stammdaten')
const findeAbschnitt = () => stammdaten.abschnitte.find(a => a.schuljahr === SCHULJAHR && a.abschnitt === HALBJAHR)
const aktuell = stammdaten.abschnitte.find(a => a.id === stammdaten.idSchuljahresabschnitt)
console.log(`Schema ${schema}: Schulnummer ${stammdaten.schulNr} (${stammdaten.schulform}), aktuell ${aktuell.schuljahr}/${aktuell.abschnitt}${dryRun ? '  [Probelauf]' : ''}`)

let abschnitt = findeAbschnitt()
if (abschnitt) {
  console.log(`Abschnitt ${SCHULJAHR}/${HALBJAHR} vorhanden (ID ${abschnitt.id})`)
} else {
  const erster = [...stammdaten.abschnitte].sort((a, b) => a.schuljahr - b.schuljahr || a.abschnitt - b.abschnitt)[0]
  const passt = erster.schuljahr === SCHULJAHR + 1 && erster.abschnitt === 1
  if (!passt) fail(`Erster Abschnitt ist ${erster.schuljahr}/${erster.abschnitt}. „Vor dem ersten“ ergäbe nicht ${SCHULJAHR}/${HALBJAHR}.`)
  if (dryRun) {
    console.log(`Abschnitt ${SCHULJAHR}/${HALBJAHR} würde vor ${erster.schuljahr}/${erster.abschnitt} angelegt (nicht wieder löschbar)`)
    console.log('Ohne Abschnitt lassen sich Klassen und Schüler im Probelauf nicht planen – Ende.')
    process.exit(0)
  }
  await api('POST', '/schule/schuljahresabschnitte/vor-erstem')
  stammdaten = await api('GET', '/schule/stammdaten')
  abschnitt = findeAbschnitt()
  if (!abschnitt) fail(`Abschnitt ${SCHULJAHR}/${HALBJAHR} wurde nicht angelegt.`)
  console.log(`Abschnitt ${SCHULJAHR}/${HALBJAHR} angelegt (ID ${abschnitt.id})`)
}

// ── 2. Klassen 10a–10c in 2025/2 (Einstellungen wie im aktuellen Abschnitt) ──

const jahrgaenge = await api('GET', '/jahrgaenge')
const jahrgang = jahrgaenge.find(j => j.kuerzel === JAHRGANG)
if (!jahrgang) fail(`Jahrgang ${JAHRGANG} nicht gefunden.`)

const vorlagen = (await api('GET', `/klassen/details/abschnitt/${stammdaten.idSchuljahresabschnitt}`))
  .filter(k => k.idJahrgang === jahrgang.id)
  .sort((a, b) => a.kuerzel.localeCompare(b.kuerzel, 'de'))
if (vorlagen.length === 0) fail(`Im aktuellen Abschnitt gibt es keine Klassen im Jahrgang ${JAHRGANG}.`)

const vorhandeneKlassen = await api('GET', `/klassen/details/abschnitt/${abschnitt.id}`)
const klassen = []
for (const v of vorlagen) {
  let k = vorhandeneKlassen.find(x => x.kuerzel === v.kuerzel)
  if (k) {
    console.log(`Klasse ${v.kuerzel} in ${SCHULJAHR}/${HALBJAHR} vorhanden (ID ${k.id})`)
  } else if (dryRun) {
    console.log(`Klasse ${v.kuerzel} würde angelegt`)
    k = { id: null, kuerzel: v.kuerzel }
  } else {
    const payload = {
      idSchuljahresabschnitt: abschnitt.id,
      kuerzel: v.kuerzel,
      idJahrgang: jahrgang.id,
      parallelitaet: v.parallelitaet,
      sortierung: v.sortierung,
      beschreibung: v.beschreibung,
      idAllgemeinbildendOrganisationsform: v.idAllgemeinbildendOrganisationsform,
      idKlassenart: v.idKlassenart,
      idSchulgliederung: v.idSchulgliederung,
    }
    k = await api('POST', '/klassen/create', payload)
    console.log(`Klasse ${v.kuerzel} angelegt (ID ${k.id})`)
  }
  klassen.push(k)
}

// ── 3. Abschlussschüler ──────────────────────────────────────────────────────

const klassenIds = new Set(klassen.map(k => k.id).filter(id => id != null))
const vorhandeneSchueler = klassenIds.size === 0 ? [] :
  ((await api('GET', `/schueler/abschnitt/${abschnitt.id}/auswahlliste`)).schueler ?? [])
    .filter(s => s && klassenIds.has(s.idKlasse) && Number(s.status) === STATUS_ABSCHLUSS)
const fehlend = Math.max(0, anzahl - vorhandeneSchueler.length)
console.log(`\nAbschlussschüler vorhanden: ${vorhandeneSchueler.length}, ${dryRun ? 'anzulegen' : 'lege an'}: ${fehlend}`)

const neue = []
for (let i = 0; i < anzahl; i++) {
  // Zufall immer für alle Plätze ziehen, damit Namen bei Wiederholung gleich bleiben
  const geschlecht = zufall() < 0.5 ? 3 : 4
  const vorname = waehle(geschlecht === 3 ? VORNAMEN_M : VORNAMEN_W)
  const nachname = waehle(NACHNAMEN)
  const tag = Math.floor(zufall() * 365)
  if (i < vorhandeneSchueler.length) continue
  const geburtsdatum = new Date(Date.UTC(2009, 7, 1) + tag * 86400000).toISOString().slice(0, 10)
  const klasse = klassen[i % klassen.length]
  if (dryRun) { neue.push({ id: null, nachname, vorname, klasse }); continue }
  const s = await api('POST', '/schueler/create', {
    nachname, vorname, alleVornamen: vorname, geschlecht, geburtsdatum,
    status: STATUS_ABSCHLUSS,
    anmeldedatum: AUFNAHMEDATUM, aufnahmedatum: AUFNAHMEDATUM,
    beginnBildungsgang: null, dauerBildungsgang: null, idReligion: null,
    idSchuljahresabschnitt: abschnitt.id, idJahrgang: jahrgang.id, idKlasse: klasse.id,
    idGrundschuleEinschulungsart: null,
  })
  neue.push({ id: s.id, nachname, vorname, klasse })
  if (neue.length % 20 === 0) console.log(`  … ${neue.length} Schüler`)
}

// ── 4. Stammschul-Vermerke (wie testdaten-stammschule.mjs: a → erste, b → gemischt, c → letzte) ──

const arten = await api('GET', '/schule/vermerkarten')
const artId = new Map(schulnummern.map(sn => [sn, arten.find(a => (a.bezeichnung ?? '').trim() === sn)?.id]))
const fehlendeArten = schulnummern.filter(sn => artId.get(sn) == null)
if (fehlendeArten.length > 0) {
  console.log(`\n⚠ Vermerkarten fehlen (${fehlendeArten.join(', ')}) – zuerst scripts/testdaten-stammschule.mjs ausführen. Keine Vermerke vergeben.`)
} else {
  const alle = [...vorhandeneSchueler.map(s => ({ id: s.id, klasse: klassen.find(k => k.id === s.idKlasse) })), ...neue]
    .filter(s => s.id != null)
  const vorhandeneVermerke = new Set()
  for (const [sn, id] of artId) {
    for (const v of (await api('GET', `/schueler/vermerke/vermerkart/${id}`)) ?? []) vorhandeneVermerke.add(v.idSchueler)
  }
  const gemischt = new Map()
  let vergeben = 0
  for (const s of alle.sort((a, b) => a.id - b.id)) {
    if (vorhandeneVermerke.has(s.id)) continue
    const pos = klassen.indexOf(s.klasse)
    let sn
    if (pos % 3 === 0) sn = schulnummern[0]
    else if (pos % 3 === 2) sn = schulnummern[schulnummern.length - 1]
    else {
      const n = gemischt.get(pos) ?? 0
      gemischt.set(pos, n + 1)
      sn = schulnummern[n % schulnummern.length]
    }
    await api('POST', '/schueler/vermerke', { idSchueler: s.id, idVermerkart: artId.get(sn), bemerkung: `Stammschule ${sn}` })
    vergeben++
  }
  console.log(`\nStammschul-Vermerke vergeben: ${vergeben}`)
}

const jeKlasse = new Map()
for (const s of neue) jeKlasse.set(s.klasse.kuerzel, (jeKlasse.get(s.klasse.kuerzel) ?? 0) + 1)
console.log(`Neue Abschlussschüler je Klasse: ${[...jeKlasse].map(([k, n]) => `${k}: ${n}`).join(', ') || '–'}`)
console.log('\nHinweis: Entlassdatum, Entlassjahrgang und erworbener Abschluss sind noch nicht gesetzt.')
