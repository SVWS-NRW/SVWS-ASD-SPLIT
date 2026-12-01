import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import type { Stammschule } from '@/models/Zuordnung'
import { loadSchulkatalog, loadVermerkarten } from '@/services/svwsService'
import { ladeSchulnummernEinstellung, normalisiereSchulnummern, speichereSchulnummernEinstellung } from '@/services/statistikDb'
import { stammschulenAusVermerkarten, type SchulkatalogEintrag } from '@/services/zuordnung'

/** Einstellungen der gemeinsamen Datenbank: die echten Schulnummern für die Statistik (ADR 0020). */
export const useEinstellungenStore = defineStore('einstellungen', () => {
  /** gespeicherte Schulnummern; null = noch nie gespeichert */
  const schulnummern = ref<string[] | null>(null)
  const katalog = ref<SchulkatalogEintrag[]>([])
  /** Schulnummern mit eigener Vermerkart (ADR 0015) */
  const vermerkSchulnummern = ref<string[]>([])
  const geladen = ref(false)
  const laedt = ref(false)

  /** Schulnummern als Stammschulen (Kürzel/Bezeichnung aus dem Katalog, feste Farbe je Position) */
  const stammschulen = computed<Stammschule[]>(() =>
    stammschulenAusVermerkarten((schulnummern.value ?? []).map(sn => ({ id: 0, bezeichnung: sn })), katalog.value))

  async function laden(neu = false): Promise<void> {
    if (laedt.value || (geladen.value && !neu)) return
    laedt.value = true
    try {
      const [gespeichert, kat, arten] = await Promise.all([ladeSchulnummernEinstellung(), loadSchulkatalog(), loadVermerkarten()])
      schulnummern.value = gespeichert
      katalog.value = kat
      vermerkSchulnummern.value = stammschulenAusVermerkarten(arten, kat).map(s => s.schulnummer)
      geladen.value = true
    } finally {
      laedt.value = false
    }
  }

  async function speichern(liste: string[]): Promise<void> {
    const normal = normalisiereSchulnummern(liste)
    await speichereSchulnummernEinstellung(normal)
    schulnummern.value = normal
  }

  function katalogEintrag(sn: string): SchulkatalogEintrag | null {
    return katalog.value.find(e => e.schulnummer === sn) ?? null
  }

  function clear(): void {
    schulnummern.value = null
    katalog.value = []
    vermerkSchulnummern.value = []
    geladen.value = false
  }

  return { schulnummern, katalog, vermerkSchulnummern, stammschulen, geladen, laedt, laden, speichern, katalogEintrag, clear }
})
