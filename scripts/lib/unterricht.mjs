// Unterricht je Lehrkraft im Abschnitt: Wochenstunden in der Primarstufe (Jg. 01–04) und in Sek I sowie
// die unterrichteten Fächer. Klassenunterricht zählt je Klasse, Fach und Lehrkraft einmal (nicht je
// Schüler); jahrgangsübergreifende Kurse zählen anteilig nach ihren Jahrgängen.

import { api } from './svwsApi.mjs'

/** @returns Map idLehrer → { primar, sek, faecher: Map Fachkürzel → Wochenstunden } */
export async function unterrichtJeLehrkraft(abschnittId) {
  const stufe = new Map((await api('GET', '/jahrgaenge')).map(j => [j.id, Number.parseInt(j.kuerzel, 10)]))
  const fachKuerzel = new Map((await api('GET', '/faecher')).map(f => [f.id, f.kuerzel]))
  const ergebnis = new Map()
  const add = (idLehrer, fachID, primar, sek) => {
    if (!ergebnis.has(idLehrer)) ergebnis.set(idLehrer, { primar: 0, sek: 0, faecher: new Map() })
    const e = ergebnis.get(idLehrer)
    e.primar += primar
    e.sek += sek
    const f = fachKuerzel.get(fachID)
    e.faecher.set(f, (e.faecher.get(f) ?? 0) + primar + sek)
  }

  const gruppen = new Map()
  for (const k of await api('GET', `/klassen/details/abschnitt/${abschnittId}`)) {
    for (const s of k.schueler ?? []) {
      const la = ((await api('GET', `/schueler/lernabschnittsdaten/${s.id}/${abschnittId}`)) ?? [])[0]
      if (!la) continue
      for (const ld of (await api('GET', `/schueler/lernabschnittsdaten/${la.id}`)).leistungsdaten ?? []) {
        if (ld.kursID != null || ld.lehrerID == null) continue
        gruppen.set(`${k.id}:${ld.fachID}:${ld.lehrerID}`, {
          lehrer: ld.lehrerID, fach: ld.fachID, stunden: ld.wochenstunden ?? 0, primar: stufe.get(k.idJahrgang) <= 4,
        })
      }
    }
  }
  for (const g of gruppen.values()) add(g.lehrer, g.fach, g.primar ? g.stunden : 0, g.primar ? 0 : g.stunden)

  for (const k of await api('GET', `/kurse/abschnitt/${abschnittId}`)) {
    if (k.idLehrer == null) continue
    const jg = k.idJahrgaenge.map(id => stufe.get(id))
    const anteil = jg.filter(x => x <= 4).length / jg.length
    add(k.idLehrer, k.idFach, k.wochenstunden * anteil, k.wochenstunden * (1 - anteil))
  }
  return ergebnis
}
