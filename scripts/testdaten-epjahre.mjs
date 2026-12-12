#!/usr/bin/env node
// Testdaten: EP-Jahre (Besuchsjahre in der Schuleingangsphase) für alle Schüler der Jahrgänge 01 und 02
// im aktuellen Abschnitt, einheitlich E2.
//
// Aufruf (Verbindungsdaten aus .env):
//   node scripts/testdaten-epjahre.mjs --dry-run   # nur anzeigen
//   node scripts/testdaten-epjahre.mjs             # setzen
//
// Wiederholbar: Es werden nur abweichende Lernabschnitte geändert.

import { api, fail, schema } from './lib/svwsApi.mjs'

const JAHRGAENGE = ['01', '02']
/** Katalog PrimarstufeSchuleingangsphaseBesuchsjahre: E2 = 2. Schulbesuchsjahr */
const EP_JAHRE_E2 = 2

const dryRun = process.argv.slice(2).includes('--dry-run')

const { idSchuljahresabschnitt } = await api('GET', '/schule/stammdaten')
console.log(`Schema ${schema}${dryRun ? '  [Probelauf]' : ''}`)

const jahrgaenge = new Set((await api('GET', '/jahrgaenge')).filter(j => JAHRGAENGE.includes(j.kuerzel)).map(j => j.id))
if (jahrgaenge.size !== JAHRGAENGE.length) fail(`Jahrgänge ${JAHRGAENGE.join(', ')} nicht vollständig vorhanden.`)

let geaendert = 0
let unveraendert = 0
// Schreiben nacheinander: parallele Änderungen führen auf dem Server zu Kollisionen
for (const k of await api('GET', `/klassen/details/abschnitt/${idSchuljahresabschnitt}`)) {
  for (const s of k.schueler ?? []) {
    for (const la of await api('GET', `/schueler/lernabschnittsdaten/${s.id}/${idSchuljahresabschnitt}`)) {
      // Maßgeblich ist der Jahrgang des Lernabschnitts, nicht der der Klasse
      if (la.klassenID !== k.id || !jahrgaenge.has(la.jahrgangID)) continue
      if (la.idEpJahre === EP_JAHRE_E2) {
        unveraendert++
        continue
      }
      if (!dryRun) await api('PATCH', `/schueler/lernabschnittsdaten/${la.id}`, { idEpJahre: EP_JAHRE_E2 })
      geaendert++
    }
  }
}
console.log(`Lernabschnitte ${dryRun ? 'zu ändern' : 'geändert'}: ${geaendert}, schon richtig: ${unveraendert}`)
