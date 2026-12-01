#!/usr/bin/env node
// Testdaten für die Stammschul-Zuordnung (ADR 0015): legt je Schulnummer eine Vermerkart an, deren
// Bezeichnung die Schulnummer ist, und vergibt an die Schüler des aktuellen Abschnitts je einen Vermerk.
//
// Aufruf (Verbindungsdaten aus .env: VITE_SVWS_URL, VITE_SVWS_SCHEMA, VITE_SVWS_USERNAME, VITE_SVWS_PASSWORD):
//   node scripts/testdaten-stammschule.mjs --dry-run              # nur anzeigen
//   node scripts/testdaten-stammschule.mjs                        # anlegen
//   node scripts/testdaten-stammschule.mjs --schulnummern 184883,190860,123456
//
// Verteilung je Jahrgang nach Klassenreihenfolge (a, b, c, …):
//   1. Klasse → alle erste Schulnummer, 2. Klasse → gemischt (reihum), 3. Klasse → alle letzte Schulnummer.
// Fehlerfälle für die Prüfungen: 3 Schüler ohne Vermerk, 2 Schüler mit Vermerken zweier Schulnummern.
// Wiederholbar: Es wird nur angelegt, was nach diesem Plan fehlt.

import { api, fail, schema } from './lib/svwsApi.mjs'

const ANZAHL_OHNE = 3
const ANZAHL_MEHRDEUTIG = 2

// ── Parameter ────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
const snIndex = argv.indexOf('--schulnummern')
const schulnummern = (snIndex >= 0 ? argv[snIndex + 1] ?? '' : '184883,190860')
  .split(',').map(s => s.trim()).filter(Boolean)
if (schulnummern.length < 2 || schulnummern.some(s => !/^\d{6}$/.test(s))) {
  fail('--schulnummern erwartet mindestens zwei 6-stellige Schulnummern, z. B. 184883,190860')
}

// ── Daten laden ──────────────────────────────────────────────────────────────

const stammdaten = await api('GET', '/schule/stammdaten')
const abschnittId = stammdaten.idSchuljahresabschnitt
console.log(`Schema ${schema}: Schulnummer ${stammdaten.schulNr} (${stammdaten.schulform}), Abschnitt-ID ${abschnittId}`)
console.log(`Stammschulen: ${schulnummern.join(', ')}${dryRun ? '  [Probelauf]' : ''}\n`)

const liste = await api('GET', `/schueler/abschnitt/${abschnittId}/auswahlliste`)
const klassen = new Map((liste.klassen ?? []).filter(Boolean).map(k => [k.id, k]))
const schueler = (liste.schueler ?? [])
  .filter(s => s && s.idKlasse != null && ![8, 9, 10].includes(Number(s.status)))
  .sort((a, b) => a.id - b.id)
if (schueler.length === 0) fail('Keine Schüler mit Klasse im aktuellen Abschnitt gefunden.')

// ── Vermerkarten sicherstellen ───────────────────────────────────────────────

let arten = await api('GET', '/schule/vermerkarten')
const artId = new Map()
for (const [i, sn] of schulnummern.entries()) {
  const vorhanden = arten.find(a => (a.bezeichnung ?? '').trim() === sn)
  if (vorhanden) {
    artId.set(sn, vorhanden.id)
    console.log(`Vermerkart ${sn} vorhanden (ID ${vorhanden.id})`)
  } else if (dryRun) {
    console.log(`Vermerkart ${sn} würde angelegt`)
  } else {
    const neu = await api('POST', '/schule/vermerkarten/new', { bezeichnung: sn, sortierung: 100 + i, istSichtbar: true })
    artId.set(sn, neu.id)
    console.log(`Vermerkart ${sn} angelegt (ID ${neu.id})`)
  }
}

// ── Plan: welcher Schüler bekommt welche Vermerke ────────────────────────────

const proJahrgang = new Map()
for (const k of klassen.values()) {
  const jg = k.idJahrgang ?? 'ohne'
  if (!proJahrgang.has(jg)) proJahrgang.set(jg, [])
  proJahrgang.get(jg).push(k)
}
const klassenPosition = new Map()
for (const liste of proJahrgang.values()) {
  liste.sort((a, b) => String(a.kuerzel).localeCompare(String(b.kuerzel), 'de'))
  liste.forEach((k, i) => klassenPosition.set(k.id, i))
}

const plan = new Map() // idSchueler → Schulnummern[]
const gemischtZaehler = new Map()
for (const s of schueler) {
  const pos = klassenPosition.get(s.idKlasse) ?? 0
  let sn
  if (pos % 3 === 0) sn = schulnummern[0]
  else if (pos % 3 === 2) sn = schulnummern[schulnummern.length - 1]
  else {
    const n = gemischtZaehler.get(s.idKlasse) ?? 0
    gemischtZaehler.set(s.idKlasse, n + 1)
    sn = schulnummern[n % schulnummern.length]
  }
  plan.set(s.id, [sn])
}

// Fehlerfälle gleichmäßig über die Liste verteilt, fest nach Position (wiederholbar)
const schritt = Math.floor(schueler.length / (ANZAHL_OHNE + ANZAHL_MEHRDEUTIG + 1))
const fehlerfaelle = schueler.filter((_, i) => i > 0 && i % schritt === 0).slice(0, ANZAHL_OHNE + ANZAHL_MEHRDEUTIG)
fehlerfaelle.slice(0, ANZAHL_OHNE).forEach(s => plan.set(s.id, []))
fehlerfaelle.slice(ANZAHL_OHNE).forEach(s => plan.set(s.id, [schulnummern[0], schulnummern[1]]))

// ── Fehlende Vermerke anlegen ────────────────────────────────────────────────

const vorhandeneVermerke = new Set()
for (const [sn, id] of artId) {
  for (const v of (await api('GET', `/schueler/vermerke/vermerkart/${id}`)) ?? []) {
    vorhandeneVermerke.add(`${v.idSchueler}:${sn}`)
  }
}

let angelegt = 0
let schonVorhanden = 0
for (const [idSchueler, sns] of plan) {
  for (const sn of sns) {
    if (vorhandeneVermerke.has(`${idSchueler}:${sn}`)) { schonVorhanden++; continue }
    if (!dryRun) {
      await api('POST', '/schueler/vermerke', { idSchueler, idVermerkart: artId.get(sn), bemerkung: `Stammschule ${sn}` })
    }
    angelegt++
    if (angelegt % 100 === 0) console.log(`  … ${angelegt} Vermerke`)
  }
}

// ── Übersicht ────────────────────────────────────────────────────────────────

const zaehler = new Map(schulnummern.map(sn => [sn, 0]))
for (const sns of plan.values()) if (sns.length === 1) zaehler.set(sns[0], zaehler.get(sns[0]) + 1)
const name = s => `${s.nachname}, ${s.vorname} (ID ${s.id}, ${klassen.get(s.idKlasse)?.kuerzel ?? '?'})`

console.log(`\nSchüler: ${schueler.length}`)
for (const [sn, n] of zaehler) console.log(`  ${sn}: ${n}`)
console.log(`  ohne Vermerk: ${fehlerfaelle.slice(0, ANZAHL_OHNE).map(name).join('; ')}`)
console.log(`  mehrdeutig:   ${fehlerfaelle.slice(ANZAHL_OHNE).map(name).join('; ')}`)
console.log(`\nVermerke ${dryRun ? 'anzulegen' : 'angelegt'}: ${angelegt}, bereits vorhanden: ${schonVorhanden}`)
