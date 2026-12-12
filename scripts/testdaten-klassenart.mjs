#!/usr/bin/env node
// Testdaten: Klassenart und Organisationsform der Schüler im aktuellen Abschnitt aus ihrer Klasse.
// MockFactory füllt die Werte nur an der Klasse, nicht am Lernabschnitt der Schüler.
//
// Aufruf (Verbindungsdaten aus .env):
//   node scripts/testdaten-klassenart.mjs --dry-run   # nur anzeigen
//   node scripts/testdaten-klassenart.mjs             # setzen
//
// Wiederholbar: Es werden nur abweichende Lernabschnitte geändert.

import { api, schema } from './lib/svwsApi.mjs'

const dryRun = process.argv.slice(2).includes('--dry-run')

const { idSchuljahresabschnitt } = await api('GET', '/schule/stammdaten')
console.log(`Schema ${schema}${dryRun ? '  [Probelauf]' : ''}`)

let geaendert = 0
let unveraendert = 0
const ohneWerte = []
for (const k of await api('GET', `/klassen/details/abschnitt/${idSchuljahresabschnitt}`)) {
  const soll = { idKlassenart: k.idKlassenart, idOrganisationsform: k.idAllgemeinbildendOrganisationsform }
  if (soll.idKlassenart == null || soll.idOrganisationsform == null) {
    ohneWerte.push(k.kuerzel)
    continue
  }
  // Schreiben nacheinander: parallele Änderungen führen auf dem Server zu Kollisionen
  for (const s of k.schueler ?? []) {
    for (const la of await api('GET', `/schueler/lernabschnittsdaten/${s.id}/${idSchuljahresabschnitt}`)) {
      if (la.klassenID !== k.id) continue
      if (la.idKlassenart === soll.idKlassenart && la.idOrganisationsform === soll.idOrganisationsform) {
        unveraendert++
        continue
      }
      if (!dryRun) await api('PATCH', `/schueler/lernabschnittsdaten/${la.id}`, soll)
      geaendert++
    }
  }
}
console.log(`Lernabschnitte ${dryRun ? 'zu ändern' : 'geändert'}: ${geaendert}, schon richtig: ${unveraendert}`)
if (ohneWerte.length) console.log(`Klassen ohne Klassenart oder Organisationsform (übersprungen): ${ohneWerte.join(', ')}`)
