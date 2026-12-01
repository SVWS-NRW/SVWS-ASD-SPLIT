#!/usr/bin/env node
// Testdaten: Herkunftsschule der Schüler ab Jahrgang 05 (Schulbesuch → vorherige Schule).
// Alle Schüler der Gesamtschule (Jg. 05–10 im aktuellen Abschnitt und die Abschlussschüler des
// Vorabschnitts) kommen aus der eigenen Primarstufe 190860. Passend zum Jahrgang werden gesetzt:
//   Wechsel in Sek I  = Schuljahr − (Jahrgang − 5),  Entlassdatum vorherige Schule = 31.07. dieses Jahres,
//   Einschulung       = Wechseljahr − 4,               Entlassjahrgang 04, Entlassgrund „Wechsel zu anderer Schule“,
//   Herkunftsart      = 11101 Übergang (analog zu Versetzung), erste Schulform Sek I = GE.
// Voraussetzung: scripts/testdaten-schulkatalog.mjs (190860 im Katalog Schulen).
//
// Aufruf (Verbindungsdaten aus .env):
//   node scripts/testdaten-herkunft.mjs --dry-run   # nur anzeigen
//   node scripts/testdaten-herkunft.mjs             # setzen
//
// Wiederholbar: Es werden nur abweichende Felder geändert.

import { api, fail, schema } from './lib/svwsApi.mjs'
import { PRIMARSTUFE } from './lib/stammschule.mjs'

const AB_JAHRGANG = 5
const ENTLASSJAHRGANG = '04'
const ENTLASSGRUND = 'Wechsel zu anderer Schule'
const HERKUNFTSART = '11101' // Übergang (analog zu Versetzung)
const ERSTE_SCHULFORM_SEK1 = 'GE'

const dryRun = process.argv.slice(2).includes('--dry-run')

const stammdaten = await api('GET', '/schule/stammdaten')
console.log(`Schema ${schema}${dryRun ? '  [Probelauf]' : ''}`)

const herkunft = (await api('GET', '/schule/schulen')).find(e => e.schulnummerStatistik === PRIMARSTUFE)
if (!herkunft) fail(`${PRIMARSTUFE} fehlt im Katalog Schulen – zuerst scripts/testdaten-schulkatalog.mjs ausführen.`)
const idEntlassgrund = (await api('GET', '/entlassgruende')).find(g => g.bezeichnung === ENTLASSGRUND)?.id
if (idEntlassgrund == null) fail(`Entlassgrund „${ENTLASSGRUND}“ fehlt.`)
const stufe = new Map((await api('GET', '/jahrgaenge')).map(j => [j.id, Number.parseInt(j.kuerzel, 10)]))

// Aktueller Abschnitt: alle Schüler ab Jg. 05; Vorabschnitt: Abschlussschüler (Status 8)
const abschnitte = [
  { id: stammdaten.idSchuljahresabschnitt, nurStatus: null },
  { id: stammdaten.abschnitte.find(a => a.id === stammdaten.idSchuljahresabschnitt)?.idVorigerAbschnitt
      ?? stammdaten.abschnitte.find(a => a.id !== stammdaten.idSchuljahresabschnitt)?.id, nurStatus: 8 },
]
const plan = new Map() // idSchueler → Sollwerte
for (const ab of abschnitte) {
  if (ab.id == null) continue
  const schuljahr = stammdaten.abschnitte.find(a => a.id === ab.id).schuljahr
  for (const k of await api('GET', `/klassen/details/abschnitt/${ab.id}`)) {
    const jg = stufe.get(k.idJahrgang)
    if (!(jg >= AB_JAHRGANG)) continue
    const wechseljahr = schuljahr - (jg - AB_JAHRGANG)
    for (const s of k.schueler ?? []) {
      if (ab.nurStatus != null && Number(s.status) !== ab.nurStatus) continue
      if (plan.has(s.id)) continue
      plan.set(s.id, {
        idVorherigeSchule: herkunft.id,
        entlassdatumVorherigeSchule: `${wechseljahr}-07-31`,
        kuerzelEntlassjahrgangVorherigeSchule: ENTLASSJAHRGANG,
        idEntlassgrundVorherigeSchule: idEntlassgrund,
        idHerkunftsartVersetzungVorherigeSchule: HERKUNFTSART,
        einschulungsjahrGrundschule: wechseljahr - 4,
        wechseljahrSekI: wechseljahr,
        kuerzelErsteSchulformSek1: ERSTE_SCHULFORM_SEK1,
      })
    }
  }
}

let geaendert = 0
let aktuell = 0
const fehler = []
const vorherBelegt = new Map()
for (const [id, soll] of plan) {
  try {
    const ist = await api('GET', `/schueler/${id}/schulbesuch`)
    const vorher = ist.idVorherigeSchule ?? 'leer'
    vorherBelegt.set(vorher, (vorherBelegt.get(vorher) ?? 0) + 1)
    const patch = Object.fromEntries(Object.entries(soll).filter(([feld, wert]) => ist[feld] !== wert))
    if (Object.keys(patch).length === 0) { aktuell++; continue }
    if (!dryRun) await api('PATCH', `/schueler/${id}/schulbesuch`, patch)
    geaendert++
  } catch (e) {
    fehler.push(`Schüler ${id}: ${e.message}`)
  }
}

console.log(`Herkunftsschule ${PRIMARSTUFE}: ${herkunft.kurzbezeichnung} (Katalog-ID ${herkunft.id})`)
console.log(`Schüler ab Jg. ${String(AB_JAHRGANG).padStart(2, '0')}: ${plan.size} – ${dryRun ? 'zu ändern' : 'geändert'} ${geaendert}, aktuell ${aktuell}`)
console.log(`Bisherige Herkunftsschule (Katalog-ID: Anzahl): ${[...vorherBelegt].map(([k, n]) => `${k}: ${n}`).join(', ')}`)
if (fehler.length > 0) {
  console.log(`\n⚠ ${fehler.length} Fehler:`)
  for (const f of fehler.slice(0, 10)) console.log(`  ${f}`)
  fail('Nicht alle Schüler konnten bearbeitet werden.')
}
