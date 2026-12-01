// Stammschul-Zuordnung der Testdaten (ADR 0015): je Schulnummer eine Vermerkart, deren Bezeichnung
// die Schulnummer ist. Regel der Testschule (PRIMUS, Vorbild Laborschule Bielefeld):
//   Jahrgänge 01–04 → Primarstufe, Jahrgänge 05–10 → Gesamtschule (ohne Oberstufe).

import { api } from './svwsApi.mjs'

export const PRIMARSTUFE = '190860'
export const SEKUNDARSTUFE = '184883'
export const SCHULNUMMERN = [PRIMARSTUFE, SEKUNDARSTUFE]

export function stammschuleFuerJahrgang(jahrgangKuerzel) {
  const stufe = Number.parseInt(jahrgangKuerzel ?? '', 10)
  if (!Number.isInteger(stufe)) return null
  return stufe <= 4 ? PRIMARSTUFE : SEKUNDARSTUFE
}

/** Liefert Schulnummer → ID der Vermerkart; fehlende Vermerkarten werden angelegt (außer im Probelauf). */
export async function sichereVermerkarten(dryRun) {
  const arten = await api('GET', '/schule/vermerkarten')
  const artId = new Map()
  for (const [i, sn] of SCHULNUMMERN.entries()) {
    const vorhanden = arten.find(a => (a.bezeichnung ?? '').trim() === sn)
    if (vorhanden) {
      artId.set(sn, vorhanden.id)
    } else if (dryRun) {
      console.log(`Vermerkart ${sn} würde angelegt`)
    } else {
      const neu = await api('POST', '/schule/vermerkarten/new', { bezeichnung: sn, sortierung: 100 + i, istSichtbar: true })
      artId.set(sn, neu.id)
      console.log(`Vermerkart ${sn} angelegt (ID ${neu.id})`)
    }
  }
  return artId
}

/**
 * Gleicht die Stammschul-Vermerke der Schüler im Plan ab (idSchueler → Schulnummern): nicht geplante
 * Vermerke werden gelöscht, fehlende angelegt. Schüler außerhalb des Plans bleiben unberührt.
 */
export async function gleicheVermerkeAb(plan, artId, dryRun) {
  const vorhanden = new Map() // idSchueler → [{ sn, idVermerk }]
  for (const [sn, id] of artId) {
    for (const v of (await api('GET', `/schueler/vermerke/vermerkart/${id}`)) ?? []) {
      if (!plan.has(v.idSchueler)) continue
      if (!vorhanden.has(v.idSchueler)) vorhanden.set(v.idSchueler, [])
      vorhanden.get(v.idSchueler).push({ sn, idVermerk: v.id })
    }
  }

  const zuLoeschen = []
  const anzulegen = []
  for (const [idSchueler, sns] of plan) {
    const ist = vorhanden.get(idSchueler) ?? []
    const behalten = new Set()
    for (const v of ist) {
      if (sns.includes(v.sn) && !behalten.has(v.sn)) behalten.add(v.sn)
      else zuLoeschen.push(v.idVermerk)
    }
    for (const sn of sns) if (!behalten.has(sn)) anzulegen.push({ idSchueler, sn })
  }

  if (!dryRun) {
    if (zuLoeschen.length > 0) await api('DELETE', '/schueler/vermerk/multiple', zuLoeschen)
    for (const [i, { idSchueler, sn }] of anzulegen.entries()) {
      await api('POST', '/schueler/vermerke', { idSchueler, idVermerkart: artId.get(sn), bemerkung: `Stammschule ${sn}` })
      if ((i + 1) % 100 === 0) console.log(`  … ${i + 1} Vermerke angelegt`)
    }
  }
  return { geloescht: zuLoeschen.length, angelegt: anzulegen.length }
}
