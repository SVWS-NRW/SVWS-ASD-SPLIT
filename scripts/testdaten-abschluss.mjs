#!/usr/bin/env node
// Testdaten für Abschlussschüler im Vorabschnitt (ADR 0016): legt den Schuljahresabschnitt 2025/2
// an (falls er fehlt), dort die Klassen 10a–10c und ca. 80 Schüler mit Status 8 (Abschluss) und
// Lernabschnitt in Jahrgang 10. Vergibt die Stammschul-Vermerke (ADR 0015) und setzt den
// erworbenen Abschluss (Lernabschnitt) sowie Entlassdatum, -jahrgang, -grund und Abschlussart
// (Schulbesuch).
//
// Aufruf (Verbindungsdaten aus .env):
//   node scripts/testdaten-abschluss.mjs --dry-run     # nur anzeigen
//   node scripts/testdaten-abschluss.mjs               # anlegen
//   node scripts/testdaten-abschluss.mjs --anzahl 80
//
// Achtung: Ein angelegter Schuljahresabschnitt lässt sich nicht wieder löschen.
// Wiederholbar: Vorhandene Abschnitte, Klassen und Abschlussschüler werden mitgezählt, es wird nur
// aufgefüllt.

import { api, fail, schema } from './lib/svwsApi.mjs'
import { sichereVermerkarten, gleicheVermerkeAb, stammschuleFuerJahrgang } from './lib/stammschule.mjs'

const SCHULJAHR = 2025
const HALBJAHR = 2
const JAHRGANG = '10'
const STATUS_ABSCHLUSS = 8
const AUFNAHMEDATUM = '2016-08-01' // Einschulung Jg. 01 im Schuljahr 2016/17 → Jg. 10 in 2025/26
const ENTLASSDATUM = '2026-07-17'  // letzter Schultag vor den Sommerferien 2026 in NRW
const PRUEFUNGSORDNUNG = 'APO-SI20' // Kurzform; der Server speichert die Langform (z. B. GE/APO-SI20/5-10)

// Verteilung der Abschlüsse (Katalog SchulabschlussAllgemeinbildend: id, Statistik-Schlüssel)
const ABSCHLUESSE = [
  { kuerzel: 'MSA_Q', id: 11000, schluessel: 'G', anteil: 30 },
  { kuerzel: 'MSA', id: 10000, schluessel: 'F', anteil: 26 },
  { kuerzel: 'EESA', id: 5001, schluessel: 'D', anteil: 14 },
  { kuerzel: 'ESA', id: 2001, schluessel: 'C', anteil: 7 },
  { kuerzel: 'OA', id: 0, schluessel: 'A', anteil: 3 },
]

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

// ── 4. Stammschul-Vermerke (Regel nach Jahrgang, scripts/lib/stammschule.mjs) ──

const plan = new Map([...vorhandeneSchueler.map(x => x.id), ...neue.map(x => x.id)]
  .filter(id => id != null).map(id => [id, [stammschuleFuerJahrgang(JAHRGANG)]]))
const artId = await sichereVermerkarten(dryRun)
const vermerke = await gleicheVermerkeAb(plan, artId, dryRun)
console.log(`\nStammschul-Vermerke (alle ${stammschuleFuerJahrgang(JAHRGANG)}): ${dryRun ? 'zu löschen' : 'gelöscht'} ${vermerke.geloescht}, ${dryRun ? 'anzulegen' : 'angelegt'} ${vermerke.angelegt}`)

// ── 5. Abschluss und Entlassdaten ────────────────────────────────────────────

const katalog = new Map((await api('GET', '/schule/allgemein/schulabschluesse/allgemeinbildend'))
  .map(e => e.historie?.at(-1) ?? e).map(h => [h.id, h]))
for (const a of ABSCHLUESSE) {
  const h = katalog.get(a.id)
  if (!h || h.kuerzel !== a.kuerzel || h.schluessel !== a.schluessel) {
    fail(`Abschlusskatalog passt nicht zu ${a.kuerzel} (ID ${a.id}, Schlüssel ${a.schluessel}).`)
  }
}
const entlassgruende = await api('GET', '/entlassgruende')
const grundId = bezeichnung => entlassgruende.find(g => g.bezeichnung === bezeichnung)?.id ?? null
const grundAbschluss = grundId('Normaler Abschluss')
const grundOhne = grundId('Schulpflicht endet') ?? grundAbschluss

// Feste Reihenfolge nach Schüler-ID, Anteile auf die tatsächliche Anzahl hochgerechnet
const abschlussSchueler = [...vorhandeneSchueler.map(s => s.id), ...neue.map(s => s.id)]
  .filter(id => id != null).sort((a, b) => a - b)
const summeAnteile = ABSCHLUESSE.reduce((n, a) => n + a.anteil, 0)
const zuteilung = []
for (const a of ABSCHLUESSE) {
  const n = Math.round(a.anteil * abschlussSchueler.length / summeAnteile)
  for (let i = 0; i < n; i++) zuteilung.push(a)
}
while (zuteilung.length < abschlussSchueler.length) zuteilung.unshift(ABSCHLUESSE[0])

const statistik = new Map(ABSCHLUESSE.map(a => [a.kuerzel, 0]))
let gesetzt = 0
for (const [i, idSchueler] of abschlussSchueler.entries()) {
  const a = zuteilung[i]
  statistik.set(a.kuerzel, statistik.get(a.kuerzel) + 1)
  if (dryRun) continue
  const lernabschnitt = ((await api('GET', `/schueler/lernabschnittsdaten/${idSchueler}/${abschnitt.id}`)) ?? [])[0]
  if (!lernabschnitt) { console.log(`  ⚠ Schüler ${idSchueler}: kein Lernabschnitt in ${SCHULJAHR}/${HALBJAHR}`); continue }
  const vorhanden = await api('GET', `/abschluesse/schueler/lernabschnittsdaten/${lernabschnitt.id}`)
  const besuch = await api('GET', `/schueler/${idSchueler}/schulbesuch`)
  if (vorhanden.idAbschlussart != null && besuch.entlassdatumDieseSchule != null) continue
  const ohne = a.id === 0
  await api('PATCH', `/abschluesse/schueler/lernabschnittsdaten/${lernabschnitt.id}`, {
    pruefungsordnung: PRUEFUNGSORDNUNG,
    idAbschluss: a.id,
    idAbschlussart: ohne ? 2 : 1, // 1 = Abschluss erreicht, 2 = ohne Abschluss
    istAbschlussPrognose: false,
  })
  await api('PATCH', `/schueler/${idSchueler}/schulbesuch`, {
    entlassdatumDieseSchule: ENTLASSDATUM,
    idEntlassjahrgangDieseSchule: jahrgang.id,
    idEntlassgrundDieseSchule: ohne ? grundOhne : grundAbschluss,
    schluesselAbschlussartAllgemeinbildendDieseSchule: a.schluessel,
  })
  gesetzt++
}
console.log(`\nAbschlüsse ${dryRun ? 'geplant' : `gesetzt (${gesetzt} neu)`}: ${[...statistik].map(([k, n]) => `${k} ${n}`).join(', ')}`)
console.log(`Entlassdatum ${ENTLASSDATUM}, Entlassjahrgang ${JAHRGANG}`)

const jeKlasse = new Map()
for (const s of neue) jeKlasse.set(s.klasse.kuerzel, (jeKlasse.get(s.klasse.kuerzel) ?? 0) + 1)
console.log(`Neue Abschlussschüler je Klasse: ${[...jeKlasse].map(([k, n]) => `${k}: ${n}`).join(', ') || '–'}`)
