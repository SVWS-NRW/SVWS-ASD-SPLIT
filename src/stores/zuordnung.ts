import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import type { LehrerZeile, SchuelerZeile, Stammschule, Unterrichtseinheit } from '@/models/Zuordnung'
import {
  loadFaecher, loadJahrgaenge, loadKlassenMitSchuelern, loadKurse, loadLehrer, loadLeistungen,
  loadPersonalabschnitt, loadSchuelerMitVermerkart, loadSchulkatalog, loadVermerkarten,
} from '@/services/svwsService'
import {
  lehrerZeilen, schuelerZeilen, stammschulenAusVermerkarten, unterrichtseinheiten, zaehlSchluessel,
} from '@/services/zuordnung'
import { useSchuljahresabschnittStore } from './schuljahresabschnitt'
import { parallel } from '@/utils/parallel'

const GLEICHZEITIG = 8

/** Daten der Ansicht „Stammschul-Zuordnung“ (ADR 0019). Nur lesend; bleibt bis Abmelden/Neu laden. */
export const useZuordnungStore = defineStore('zuordnung', () => {
  const stammschulen = ref<Stammschule[]>([])
  const schueler = ref<SchuelerZeile[]>([])
  const lehrer = ref<LehrerZeile[]>([])
  const einheiten = ref<Unterrichtseinheit[]>([])

  const schuelerGeladen = ref(false)
  const lehrerGeladen = ref(false)
  const laedtSchueler = ref(false)
  const laedtLehrer = ref(false)
  const fehlerSchueler = ref<string | null>(null)
  const fehlerLehrer = ref<string | null>(null)
  const fortschritt = ref<{ schritt: string; fertig: number; gesamt: number } | null>(null)

  // Zwischenergebnisse für den Lehrer-Reiter
  let klassenAktuell: Awaited<ReturnType<typeof loadKlassenMitSchuelern>> = []

  const schulnummern = computed(() => stammschulen.value.map(s => s.schulnummer))
  const stammschuleZu = (sn: string | null) => stammschulen.value.find(s => s.schulnummer === sn) ?? null

  async function ladeSchueler(neu = false): Promise<void> {
    if (laedtSchueler.value || (schuelerGeladen.value && !neu)) return
    laedtSchueler.value = true
    fehlerSchueler.value = null
    try {
      const abschnittStore = useSchuljahresabschnittStore()
      const aktuell = abschnittStore.aktuell
      if (!aktuell) throw new Error('Kein aktueller Schuljahresabschnitt.')
      const vorabschnitt = abschnittStore.vorabschnitt

      const [arten, katalog, jahrgaenge] = await Promise.all([loadVermerkarten(), loadSchulkatalog(), loadJahrgaenge()])
      stammschulen.value = stammschulenAusVermerkarten(arten, katalog)

      const vermerke = new Map<number, Set<string>>()
      await Promise.all(stammschulen.value.map(async s => {
        for (const id of await loadSchuelerMitVermerkart(s.idVermerkart)) {
          vermerke.set(id, (vermerke.get(id) ?? new Set()).add(s.schulnummer))
        }
      }))

      klassenAktuell = await loadKlassenMitSchuelern(aktuell.id, jahrgaenge)
      const zeilen = schuelerZeilen(klassenAktuell, 'aktuell', vermerke)
      if (vorabschnitt) {
        const klassenVor = await loadKlassenMitSchuelern(vorabschnitt.id, jahrgaenge)
        zeilen.push(...schuelerZeilen(klassenVor, 'vorabschnitt', vermerke))
      }
      schueler.value = zeilen
      schuelerGeladen.value = true
      if (neu) { lehrerGeladen.value = false; lehrer.value = []; einheiten.value = [] }
    } catch (e) {
      fehlerSchueler.value = e instanceof Error ? e.message : String(e)
      throw e
    } finally {
      laedtSchueler.value = false
    }
  }

  async function ladeLehrer(neu = false): Promise<void> {
    if (laedtLehrer.value || (lehrerGeladen.value && !neu)) return
    laedtLehrer.value = true
    fehlerLehrer.value = null
    try {
      if (!schuelerGeladen.value || neu) await ladeSchueler(neu)
      const aktuell = useSchuljahresabschnittStore().aktuell!

      const [liste, faecher, kurse] = await Promise.all([loadLehrer(), loadFaecher(), loadKurse(aktuell.id)])

      fortschritt.value = { schritt: 'Personaldaten der Lehrkräfte', fertig: 0, gesamt: liste.length }
      const personal = new Map(await parallel(liste, GLEICHZEITIG,
        async l => [l.id, await loadPersonalabschnitt(l.id, aktuell.id)] as const,
        fertig => { fortschritt.value!.fertig = fertig }))

      const schuelerInKlassen = klassenAktuell.flatMap(k => k.schueler.map(s => ({ klasse: k.kuerzel, idKlasse: k.id, idSchueler: s.id })))
      fortschritt.value = { schritt: 'Unterricht der Schüler', fertig: 0, gesamt: schuelerInKlassen.length }
      const klassenLeistungen = await parallel(schuelerInKlassen, GLEICHZEITIG,
        async s => ({ ...s, leistungen: await loadLeistungen(s.idSchueler, aktuell.id) }),
        fertig => { fortschritt.value!.fertig = fertig })

      const zuordnung = new Map(schueler.value.filter(s => s.abschnitt === 'aktuell').map(s => [s.id, zaehlSchluessel(s)]))
      einheiten.value = unterrichtseinheiten(klassenLeistungen, kurse, faecher, zuordnung)
      lehrer.value = lehrerZeilen(liste, personal, einheiten.value, schulnummern.value)
        .sort((a, b) => a.kuerzel.localeCompare(b.kuerzel, 'de'))
      lehrerGeladen.value = true
    } catch (e) {
      fehlerLehrer.value = e instanceof Error ? e.message : String(e)
      throw e
    } finally {
      laedtLehrer.value = false
      fortschritt.value = null
    }
  }

  function clear(): void {
    stammschulen.value = []
    schueler.value = []
    lehrer.value = []
    einheiten.value = []
    klassenAktuell = []
    schuelerGeladen.value = false
    lehrerGeladen.value = false
    fehlerSchueler.value = null
    fehlerLehrer.value = null
    fortschritt.value = null
  }

  return {
    stammschulen, schueler, lehrer, einheiten, schulnummern, stammschuleZu,
    schuelerGeladen, lehrerGeladen, laedtSchueler, laedtLehrer, fehlerSchueler, fehlerLehrer, fortschritt,
    ladeSchueler, ladeLehrer, clear,
  }
})
