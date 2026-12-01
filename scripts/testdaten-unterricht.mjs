#!/usr/bin/env node
// Testdaten für die Unterrichtsverteilung (ADR 0018) im aktuellen Abschnitt.
//
// • Klassenunterricht (Kursart PUK) nach einer vereinfachten Test-Stundentafel – keine amtliche:
//     Jg. 01–04: D 6, M 5, SU 3, E 2, SP 3, KU 2, MU 2
//     Jg. 05–10: D 4, M 4, E 4, NW 3, GL 3, SP 3, KU 2, MU 2, AL 2 (ab Jg. 07)
// • Jahrgangsübergreifende Lerngruppen (Kursart PUT) – diese Fächer laufen in den Jahrgängen der
//   Gruppe nicht im Klassenverband, sondern in Kursen (KURSGRUPPEN):
//     Jg. 04+05:    SP, KU, MU  → Schüler der Primarstufe (190860) und der Gesamtschule (184883)
//                                gemeinsam in einem Kurs – Testfall für ADR 0018
//     Jg. 01–03:    SU          → nur Primarstufe
//     Jg. 07–10:    KU          → nur Gesamtschule
//   Je Parallelität (a, b, c) werden die Klassen der Gruppe zusammengelegt und in Kurse mit ca.
//   KURS_GROESSE Schülern aufgeteilt; jeder Kurs bekommt einen gleich großen Teil jeder Klasse.
//   Kürzel: Fach-Jahrgänge Parallelität Nummer, z. B. SP-45a1, SU-13b3, KU-710c2.
// • Lehrkräfte: D und M unterrichtet die erste Klassenleitung, alle übrigen Klassenfächer und Kurse
//   werden reihum auf alle Lehrkräfte verteilt.
//
// Aufruf (Verbindungsdaten aus .env):
//   node scripts/testdaten-unterricht.mjs --dry-run   # nur anzeigen
//   node scripts/testdaten-unterricht.mjs             # anlegen
//
// Wiederholbar: Fehlende Fächer, Kurse und Leistungsdaten werden angelegt. Vorhandene Leistungsdaten
// im Klassenverband bleiben unverändert; liegt ein Fach laut Plan im Kurs, werden Kurs, Kursart,
// Lehrkraft und Wochenstunden des vorhandenen Datensatzes auf den Kurs umgestellt. Die Lehrkraft
// eines vorhandenen Kurses bleibt erhalten.

import { api, fail, schema } from './lib/svwsApi.mjs'

const STUNDENTAFEL_PRIMAR = { D: 6, M: 5, SU: 3, E: 2, SP: 3, KU: 2, MU: 2 }
const STUNDENTAFEL_SEK = { D: 4, M: 4, E: 4, NW: 3, GL: 3, SP: 3, KU: 2, MU: 2, AL: 2 }
const AL_AB_JAHRGANG = 7
const KURSGRUPPEN = [
  { jahrgaenge: ['04', '05'], faecher: ['SP', 'KU', 'MU'] },
  { jahrgaenge: ['01', '02', '03'], faecher: ['SU'] },
  { jahrgaenge: ['07', '08', '09', '10'], faecher: ['KU'] },
]
const KURS_GROESSE = 25
const KLASSENUNTERRICHT = 'PUK'
const KURSUNTERRICHT = 'PUT'
const PARALLEL = 1 // parallele Creates führen beim Server zu Kollisionen bei der ID-Vergabe (HTTP 500)

// Fächer, die fehlen dürfen und dann angelegt werden (Bezeichnung aus dem Fach-Katalog)
const NEUE_FAECHER = { SU: 'Sachunterricht', SP: 'Sport', KU: 'Kunst', MU: 'Musik', NW: 'Naturwissenschaften', GL: 'Gesellschaftslehre', AL: 'Arbeitslehre' }

const dryRun = process.argv.slice(2).includes('--dry-run')

async function parallel(items, fn) {
  let i = 0
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (i < items.length) await fn(items[i++])
  }))
}

// ── Grunddaten ───────────────────────────────────────────────────────────────

const stammdaten = await api('GET', '/schule/stammdaten')
const abschnittId = stammdaten.idSchuljahresabschnitt
console.log(`Schema ${schema}: Schulnummer ${stammdaten.schulNr} (${stammdaten.schulform}), Abschnitt-ID ${abschnittId}${dryRun ? '  [Probelauf]' : ''}`)

const jahrgaenge = new Map((await api('GET', '/jahrgaenge')).map(j => [j.id, j.kuerzel]))
const jahrgangId = new Map([...jahrgaenge].map(([id, k]) => [k, id]))
const klassen = (await api('GET', `/klassen/details/abschnitt/${abschnittId}`))
  .map(k => ({ ...k, jahrgang: jahrgaenge.get(k.idJahrgang) }))
  .sort((a, b) => a.kuerzel.localeCompare(b.kuerzel, 'de'))
const lehrer = (await api('GET', '/lehrer')).filter(l => l.istAktiv !== false).sort((a, b) => a.id - b.id)
if (klassen.length === 0 || lehrer.length === 0) fail('Klassen oder Lehrkräfte fehlen.')

let reihum = 0
const naechsteLehrkraft = () => lehrer[reihum++ % lehrer.length].id

// ── 1. Fächer ────────────────────────────────────────────────────────────────

let faecher = await api('GET', '/faecher')
const fachId = () => new Map(faecher.map(f => [f.kuerzel, f.id]))
for (const [kuerzel, bezeichnung] of Object.entries(NEUE_FAECHER)) {
  if (fachId().has(kuerzel)) continue
  if (dryRun) { console.log(`Fach ${kuerzel} würde angelegt`); continue }
  const f = await api('POST', '/faecher/create', { kuerzel, kuerzelStatistik: kuerzel, bezeichnung })
  faecher.push(f)
  console.log(`Fach ${kuerzel} angelegt (ID ${f.id})`)
}
const fach = fachId()

// ── 2. Plan: Unterricht je Schüler ───────────────────────────────────────────

const plan = new Map()   // idSchueler → [{ fach, wochenstunden, lehrer, kursart, kurs }]
const kursPlan = []      // { kuerzel, fach, wochenstunden, lehrer, schueler[] }

function stundentafel(jg) {
  const stufe = Number.parseInt(jg, 10)
  if (stufe <= 4) return { ...STUNDENTAFEL_PRIMAR }
  const tafel = { ...STUNDENTAFEL_SEK }
  if (stufe < AL_AB_JAHRGANG) delete tafel.AL
  return tafel
}

for (const k of klassen) {
  const tafel = stundentafel(k.jahrgang)
  const klassenleitung = k.klassenLeitungen?.[0] ?? null
  const imKurs = KURSGRUPPEN.find(g => g.jahrgaenge.includes(k.jahrgang))?.faecher ?? []
  for (const [f, wst] of Object.entries(tafel)) {
    if (imKurs.includes(f)) continue
    const l = (f === 'D' || f === 'M') && klassenleitung ? klassenleitung : naechsteLehrkraft()
    for (const s of k.schueler ?? []) {
      if (!plan.has(s.id)) plan.set(s.id, [])
      plan.get(s.id).push({ fach: f, wochenstunden: wst, lehrer: l, kursart: KLASSENUNTERRICHT, kurs: null })
    }
  }
}

// Jahrgangsübergreifende Kurse je Gruppe und Parallelität (a, b, c …)
const parallelitaet = k => k.kuerzel.slice(k.jahrgang.length)
function teile(ids, n) {
  const teile = []
  let start = 0
  for (let i = 0; i < n; i++) {
    const groesse = Math.floor(ids.length / n) + (i < ids.length % n ? 1 : 0)
    teile.push(ids.slice(start, start + groesse))
    start += groesse
  }
  return teile
}
for (const gruppe of KURSGRUPPEN) {
  const code = gruppe.jahrgaenge.map(jg => Number.parseInt(jg, 10)).filter((_, i, a) => i === 0 || i === a.length - 1).join('')
  for (const f of gruppe.faecher) {
    const wst = new Set(gruppe.jahrgaenge.map(jg => stundentafel(jg)[f]))
    if (wst.size !== 1 || wst.has(undefined)) fail(`Fach ${f} hat in den Jahrgängen ${gruppe.jahrgaenge.join(', ')} nicht dieselben Wochenstunden.`)
  }
  const pool = klassen.filter(k => gruppe.jahrgaenge.includes(k.jahrgang))
  for (const p of [...new Set(pool.map(parallelitaet))].sort()) {
    const klassenP = pool.filter(k => parallelitaet(k) === p)
    const anzahl = klassenP.reduce((n, k) => n + (k.schueler ?? []).length, 0)
    const n = Math.max(1, Math.round(anzahl / KURS_GROESSE))
    const anteile = klassenP.map(k => teile((k.schueler ?? []).map(s => s.id).sort((a, b) => a - b), n))
    for (const f of gruppe.faecher) {
      for (let nr = 1; nr <= n; nr++) {
        kursPlan.push({
          kuerzel: `${f}-${code}${p}${nr}`,
          fach: f,
          jahrgaenge: gruppe.jahrgaenge,
          wochenstunden: stundentafel(gruppe.jahrgaenge[0])[f],
          lehrer: naechsteLehrkraft(),
          schueler: anteile.flatMap(a => a[nr - 1]),
        })
      }
    }
  }
}

// ── 3. Kurse ─────────────────────────────────────────────────────────────────

const vorhandeneKurse = new Map((await api('GET', `/kurse/abschnitt/${abschnittId}`)).map(k => [k.kuerzel, k]))
const kursId = new Map([...vorhandeneKurse].map(([kuerzel, k]) => [kuerzel, k.id]))
let kurseNeu = 0
for (const [i, k] of kursPlan.entries()) {
  const vorhanden = vorhandeneKurse.get(k.kuerzel)
  if (vorhanden) {
    if (vorhanden.idLehrer != null) k.lehrer = vorhanden.idLehrer
    continue
  }
  kurseNeu++
  if (dryRun) continue
  const neu = await api('POST', '/kurse/create', {
    idSchuljahresabschnitt: abschnittId,
    kuerzel: k.kuerzel,
    idJahrgaenge: k.jahrgaenge.map(jg => jahrgangId.get(jg)),
    idFach: fach.get(k.fach),
    idLehrer: k.lehrer,
    kursartAllg: KURSUNTERRICHT,
    sortierung: 100 + i,
    istSichtbar: true,
    schienen: [],
    wochenstunden: k.wochenstunden,
    wochenstundenLehrer: k.wochenstunden,
    idKursFortschreibungsart: 0,
    schulnummer: null,
    istEpochalunterricht: false,
    bezeichnungZeugnis: NEUE_FAECHER[k.fach] ?? k.fach,
  })
  kursId.set(k.kuerzel, neu.id)
}
for (const k of kursPlan) {
  for (const id of k.schueler) {
    const eintrag = plan.get(id)
    if (eintrag) eintrag.push({ fach: k.fach, wochenstunden: k.wochenstunden, lehrer: k.lehrer, kursart: KURSUNTERRICHT, kurs: k.kuerzel })
  }
}
console.log(`Kurse: ${kursPlan.length} geplant, ${kurseNeu} ${dryRun ? 'anzulegen' : 'angelegt'}`)

// ── 4. Leistungsdaten ────────────────────────────────────────────────────────

let angelegt = 0
let umgestellt = 0
let vorhanden = 0
const fehler = []
let fertig = 0
await parallel([...plan], async ([idSchueler, unterricht]) => {
  try {
    const la = ((await api('GET', `/schueler/lernabschnittsdaten/${idSchueler}/${abschnittId}`)) ?? [])[0]
    if (!la) throw new Error('kein Lernabschnitt im aktuellen Abschnitt')
    const ist = (await api('GET', `/schueler/lernabschnittsdaten/${la.id}`))?.leistungsdaten ?? []
    for (const u of unterricht) {
      const idFach = fach.get(u.fach)
      const idKurs = u.kurs ? kursId.get(u.kurs) ?? null : null
      const alt = ist.find(ld => ld.fachID === idFach)
      if (alt) {
        vorhanden++
        if (u.kurs) {
          const soll = { kursID: idKurs, kursart: u.kursart, lehrerID: u.lehrer, wochenstunden: u.wochenstunden }
          const patch = Object.fromEntries(Object.entries(soll).filter(([feld, wert]) => wert != null && alt[feld] !== wert))
          if (Object.keys(patch).length > 0) {
            if (!dryRun) await api('PATCH', `/schueler/leistungsdaten/${alt.id}`, patch)
            umgestellt++
          }
        }
        continue
      }
      angelegt++
      if (dryRun) continue
      const ld = await api('POST', '/schueler/leistungsdaten/create', {
        lernabschnittID: la.id, fachID: idFach, kursart: u.kursart, aufZeugnis: true,
        lehrerID: u.lehrer, wochenstunden: u.wochenstunden,
      })
      if (idKurs != null) await api('PATCH', `/schueler/leistungsdaten/${ld.id}`, { kursID: idKurs })
    }
  } catch (e) {
    fehler.push(`Schüler ${idSchueler}: ${e.message}`)
  }
  if (++fertig % 100 === 0) console.log(`  … ${fertig}/${plan.size} Schüler`)
})

// ── Übersicht ────────────────────────────────────────────────────────────────

console.log(`\nLeistungsdaten ${dryRun ? 'anzulegen' : 'angelegt'}: ${angelegt}, vorhanden: ${vorhanden}, auf Kurs ${dryRun ? 'umzustellen' : 'umgestellt'}: ${umgestellt}`)
for (const g of KURSGRUPPEN) {
  const kurse = kursPlan.filter(k => k.jahrgaenge === g.jahrgaenge)
  console.log(`Kurse Jg. ${g.jahrgaenge.join('+')}: ${kurse.map(k => `${k.kuerzel} (${k.schueler.length})`).join(', ')}`)
}
if (fehler.length > 0) {
  console.log(`\n⚠ ${fehler.length} Fehler:`)
  for (const f of fehler.slice(0, 10)) console.log(`  ${f}`)
}
