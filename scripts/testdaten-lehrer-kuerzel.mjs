#!/usr/bin/env node
// Testdaten: Statistik-Kürzel aller Lehrkräfte aus dem bestehenden Kürzel.
//   1. Großschreibung, Umlaute ersetzen (Ä → AE, ß → SS), Akzente und Sonderzeichen entfernen
//   2. nach 4 Zeichen abschneiden
//   3. ist das Ergebnis nicht eindeutig: erste 3 Zeichen und eine Ziffer ab 1 (alle Betroffenen,
//      in der Reihenfolge der Lehrer-ID)
//
// Aufruf (Verbindungsdaten aus .env):
//   node scripts/testdaten-lehrer-kuerzel.mjs --dry-run   # nur anzeigen
//   node scripts/testdaten-lehrer-kuerzel.mjs             # setzen
//
// Wiederholbar: Gleiche Kürzel ergeben dieselben Statistik-Kürzel, geändert wird nur Abweichendes.

import { api, fail, schema } from './lib/svwsApi.mjs'

const dryRun = process.argv.slice(2).includes('--dry-run')

const ERSATZ = { 'Ä': 'AE', 'Ö': 'OE', 'Ü': 'UE', 'ẞ': 'SS', 'Ø': 'O', 'Æ': 'AE', 'Œ': 'OE', 'Ł': 'L', 'Đ': 'D' }
const bereinige = kuerzel => kuerzel
  .normalize('NFC')
  .toUpperCase() // macht auch aus ß ein SS
  .replace(/[ÄÖÜẞØÆŒŁĐ]/g, z => ERSATZ[z])
  .normalize('NFD') // Akzente abtrennen …
  .replace(/[^A-Z0-9]/g, '') // … und mit allen übrigen Sonderzeichen entfernen

const lehrer = (await api('GET', '/lehrer')).sort((a, b) => a.id - b.id)
console.log(`Schema ${schema}${dryRun ? '  [Probelauf]' : ''}`)

const kurz = lehrer.map(l => ({ id: l.id, kuerzel: l.kuerzel, kurz: bereinige(l.kuerzel ?? '').slice(0, 4) }))
const ohne = kurz.filter(l => !l.kurz)
if (ohne.length) fail(`Lehrkräfte ohne verwertbares Kürzel (ID): ${ohne.map(l => l.id).join(', ')}`)

const haeufigkeit = new Map()
for (const l of kurz) haeufigkeit.set(l.kurz, (haeufigkeit.get(l.kurz) ?? 0) + 1)
const vergeben = new Set(kurz.filter(l => haeufigkeit.get(l.kurz) === 1).map(l => l.kurz))
const zaehler = new Map()
for (const l of kurz) {
  if (haeufigkeit.get(l.kurz) === 1) {
    l.neu = l.kurz
    continue
  }
  const stamm = l.kurz.slice(0, 3)
  let n = zaehler.get(stamm) ?? 0
  do n++
  while (vergeben.has(`${stamm}${n}`))
  if (n > 9) fail(`Mehr als 9 gleiche Kürzel für „${stamm}“.`)
  zaehler.set(stamm, n)
  l.neu = `${stamm}${n}`
  vergeben.add(l.neu)
}

let geaendert = 0
let unveraendert = 0
for (const l of kurz) {
  const stamm = await api('GET', `/lehrer/${l.id}/stammdaten`)
  if (stamm.kuerzelStatistik === l.neu) {
    unveraendert++
    continue
  }
  // Schreiben nacheinander: parallele Änderungen führen auf dem Server zu Kollisionen
  if (!dryRun) await api('PATCH', `/lehrer/${l.id}/stammdaten`, { kuerzelStatistik: l.neu })
  geaendert++
}

const angepasst = kurz.filter(l => l.neu !== l.kuerzel)
console.log(`Abweichend vom Kürzel (${angepasst.length}): ${angepasst.map(l => `${l.kuerzel}→${l.neu}`).join(', ')}`)
console.log(`Statistik-Kürzel ${dryRun ? 'zu ändern' : 'geändert'}: ${geaendert}, schon richtig: ${unveraendert}`)
