#!/usr/bin/env node
// Testdaten: legt die beteiligten Schulnummern im Katalog „Schulen“ an (bzw. gleicht sie ab) und
// vergibt ein Kürzel. Name, Kurzbezeichnung, Schulform, Adresse und Kontaktdaten kommen aus der
// amtlichen Schuldatei des SVWS-Servers (jeweils der heute gültige Eintrag).
//
// Aufruf (Verbindungsdaten aus .env):
//   node scripts/testdaten-schulkatalog.mjs --dry-run   # nur anzeigen
//   node scripts/testdaten-schulkatalog.mjs             # anlegen / abgleichen

import { api, fail, schema } from './lib/svwsApi.mjs'
import { PRIMARSTUFE, SEKUNDARSTUFE } from './lib/stammschule.mjs'

const KUERZEL = { [PRIMARSTUFE]: 'LSB-G', [SEKUNDARSTUFE]: 'LSB-GE' }
// Schulform der Schuldatei → ID im Katalog Schulform (G = Grundschule, GE = Gesamtschule)
const SCHULFORM_ID = { '02': 3000, '15': 4000 }
// Codes der Erreichbarkeiten in der Schuldatei
const TELEFON = '02'
const FAX = '04'
const EMAIL = '01'

const dryRun = process.argv.slice(2).includes('--dry-run')
console.log(`Schema ${schema}${dryRun ? '  [Probelauf]' : ''}`)

function gueltigHeute(eintraege) {
  const heute = new Date().toISOString().slice(0, 10)
  const iso = d => d.split('.').reverse().join('-') // TT.MM.JJJJ → JJJJ-MM-TT
  return (eintraege ?? []).filter(e => iso(e.gueltigab) <= heute && heute <= iso(e.gueltigbis))
}

const katalog = await api('GET', '/schule/schulen')

for (const [schulnummer, kuerzel] of Object.entries(KUERZEL)) {
  const sd = await api('GET', `/schuldatei/schule/${schulnummer}`)
  const adresse = gueltigHeute(sd.adressen).find(a => a.hauptstandortadresse === '1') ?? gueltigHeute(sd.adressen)[0]
  const kontakt = code => gueltigHeute(sd.erreichbarkeiten).find(e => e.codekey === code)?.codewert ?? null
  const schulform = gueltigHeute(sd.grunddaten?.schulform).find(s => s.schulformcode === 'Schulform')?.schulformwert
  if (!(schulform in SCHULFORM_ID)) fail(`${schulnummer}: Schulform ${schulform} der Schuldatei ist nicht zugeordnet.`)
  const strasse = adresse?.strasse?.match(/^(.*?)\s+(\d+\S*)$/)

  const soll = {
    kuerzel,
    kurzbezeichnung: sd.grunddaten.kurzbezeichnung,
    name: [sd.amtsbez1, sd.amtsbez2, sd.amtsbez3].filter(Boolean).join(' '),
    idSchulform: SCHULFORM_ID[schulform],
    strassenname: strasse ? strasse[1] : adresse?.strasse ?? null,
    hausnummer: strasse ? strasse[2] : null,
    plz: adresse?.postleitzahl ?? null,
    ort: adresse?.ort ?? null,
    telefon: kontakt(TELEFON),
    fax: kontakt(FAX),
    email: kontakt(EMAIL),
  }

  const belegt = katalog.find(e => e.kuerzel === kuerzel && e.schulnummerStatistik !== schulnummer)
  if (belegt) fail(`Kürzel ${kuerzel} ist schon an ${belegt.schulnummerStatistik} vergeben.`)

  const vorhanden = katalog.find(e => e.schulnummerStatistik === schulnummer)
  if (!vorhanden) {
    if (!dryRun) {
      // schulnummerStatistik nur beim Anlegen (nicht patchbar), schulnummerIntern vergibt der Server
      const neu = await api('POST', '/schule/schulen/create', { ...soll, schulnummerStatistik: schulnummer, sortierung: 32000, istSichtbar: true })
      console.log(`${schulnummer} angelegt (ID ${neu.id}): ${kuerzel} – ${soll.kurzbezeichnung}`)
    } else {
      console.log(`${schulnummer} würde angelegt: ${JSON.stringify(soll)}`)
    }
    continue
  }
  const patch = Object.fromEntries(Object.entries(soll).filter(([feld, wert]) => vorhanden[feld] !== wert))
  if (Object.keys(patch).length === 0) {
    console.log(`${schulnummer} aktuell (ID ${vorhanden.id}): ${kuerzel}`)
  } else {
    if (!dryRun) await api('PATCH', `/schule/schulen/${vorhanden.id}`, patch)
    console.log(`${schulnummer} ${dryRun ? 'würde geändert' : 'geändert'} (ID ${vorhanden.id}): ${Object.keys(patch).join(', ')}`)
  }
}
