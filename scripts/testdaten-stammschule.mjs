#!/usr/bin/env node
// Testdaten für die Stammschul-Zuordnung (ADR 0015) im aktuellen Abschnitt: legt je Schulnummer eine
// Vermerkart an, deren Bezeichnung die Schulnummer ist, und gleicht die Vermerke der Schüler ab.
//
// Regel (scripts/lib/stammschule.mjs): Jahrgänge 01–04 → 190860 (Primarstufe),
// Jahrgänge 05–10 → 184883 (Gesamtschule). Fehlerfälle für die Prüfungen: 3 Schüler ohne Vermerk,
// 2 Schüler mit Vermerken beider Schulnummern.
//
// Aufruf (Verbindungsdaten aus .env):
//   node scripts/testdaten-stammschule.mjs --dry-run   # nur anzeigen
//   node scripts/testdaten-stammschule.mjs             # abgleichen
//
// Wiederholbar: Abweichende Stammschul-Vermerke werden gelöscht, fehlende angelegt. Abschlussschüler
// des Vorabschnitts bearbeitet scripts/testdaten-abschluss.mjs.

import { api, fail, schema } from './lib/svwsApi.mjs'
import { SCHULNUMMERN, sichereVermerkarten, gleicheVermerkeAb, stammschuleFuerJahrgang } from './lib/stammschule.mjs'

const ANZAHL_OHNE = 3
const ANZAHL_MEHRDEUTIG = 2

const dryRun = process.argv.slice(2).includes('--dry-run')

// ── Daten laden ──────────────────────────────────────────────────────────────

const stammdaten = await api('GET', '/schule/stammdaten')
const abschnittId = stammdaten.idSchuljahresabschnitt
console.log(`Schema ${schema}: Schulnummer ${stammdaten.schulNr} (${stammdaten.schulform}), Abschnitt-ID ${abschnittId}${dryRun ? '  [Probelauf]' : ''}`)

// Schüler über die Klassen des Abschnitts bestimmen – die Auswahlliste enthält auch Schüler ohne
// Lernabschnitt in diesem Abschnitt (docs/adr/memory.md).
const jahrgaenge = new Map((await api('GET', '/jahrgaenge')).map(j => [j.id, j.kuerzel]))
const schueler = []
for (const k of await api('GET', `/klassen/details/abschnitt/${abschnittId}`)) {
  for (const s of k.schueler ?? []) schueler.push({ ...s, klasse: k.kuerzel, jahrgang: jahrgaenge.get(k.idJahrgang) })
}
schueler.sort((a, b) => a.id - b.id)
if (schueler.length === 0) fail('Keine Schüler in Klassen des aktuellen Abschnitts gefunden.')

// ── Plan ─────────────────────────────────────────────────────────────────────

const plan = new Map()
const ohneJahrgang = []
for (const s of schueler) {
  const sn = stammschuleFuerJahrgang(s.jahrgang)
  if (sn) plan.set(s.id, [sn])
  else ohneJahrgang.push(s)
}

// Fehlerfälle gleichmäßig über die Liste verteilt, fest nach Position (wiederholbar)
const schritt = Math.max(1, Math.floor(schueler.length / (ANZAHL_OHNE + ANZAHL_MEHRDEUTIG + 1)))
const fehlerfaelle = schueler.filter((_, i) => i > 0 && i % schritt === 0).slice(0, ANZAHL_OHNE + ANZAHL_MEHRDEUTIG)
fehlerfaelle.slice(0, ANZAHL_OHNE).forEach(s => plan.set(s.id, []))
fehlerfaelle.slice(ANZAHL_OHNE).forEach(s => plan.set(s.id, [...SCHULNUMMERN]))

// ── Abgleich ─────────────────────────────────────────────────────────────────

const artId = await sichereVermerkarten(dryRun)
const { geloescht, angelegt } = await gleicheVermerkeAb(plan, artId, dryRun)

// ── Übersicht ────────────────────────────────────────────────────────────────

const name = s => `${s.nachname}, ${s.vorname} (ID ${s.id}, ${s.klasse})`
const jeJahrgang = new Map()
for (const s of schueler) {
  const sns = plan.get(s.id) ?? []
  const wert = sns.length === 0 ? 'ohne' : sns.join('+')
  if (!jeJahrgang.has(s.jahrgang)) jeJahrgang.set(s.jahrgang, new Map())
  const z = jeJahrgang.get(s.jahrgang)
  z.set(wert, (z.get(wert) ?? 0) + 1)
}
console.log(`\nSchüler: ${schueler.length}`)
for (const [jg, z] of [...jeJahrgang].sort()) console.log(`  Jg. ${jg}: ${[...z].map(([w, n]) => `${w} ${n}`).join(', ')}`)
if (ohneJahrgang.length > 0) console.log(`  ⚠ ohne Jahrgang (nicht bearbeitet): ${ohneJahrgang.map(name).join('; ')}`)
console.log(`  ohne Vermerk: ${fehlerfaelle.slice(0, ANZAHL_OHNE).map(name).join('; ')}`)
console.log(`  mehrdeutig:   ${fehlerfaelle.slice(ANZAHL_OHNE).map(name).join('; ')}`)
console.log(`\nVermerke ${dryRun ? 'zu löschen' : 'gelöscht'}: ${geloescht}, ${dryRun ? 'anzulegen' : 'angelegt'}: ${angelegt}`)
