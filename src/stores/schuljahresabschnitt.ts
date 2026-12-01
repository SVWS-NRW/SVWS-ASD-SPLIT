import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import type { Schuljahresabschnitt, Schulstammdaten } from '@/models/Schule'

export const useSchuljahresabschnittStore = defineStore('schuljahresabschnitt', () => {
  const abschnitte = ref<Schuljahresabschnitt[]>([])
  const aktuellId = ref<number | null>(null)

  const aktuell = computed(() =>
    abschnitte.value.find(a => a.id === aktuellId.value) ?? null
  )

  function setFromStammdaten(stammdaten: Schulstammdaten): void {
    abschnitte.value = stammdaten.abschnitte.map(a => ({
      id: a.id,
      schuljahr: a.schuljahr,
      abschnitt: a.abschnitt,
      bezeichnung: `${a.schuljahr}/${a.schuljahr + 1} · ${a.abschnitt}. Halbjahr`,
      istAktuell: a.id === stammdaten.idSchuljahresabschnitt,
    }))
    aktuellId.value = stammdaten.idSchuljahresabschnitt
  }

  function clear(): void {
    abschnitte.value = []
    aktuellId.value = null
  }

  return { abschnitte, aktuellId, aktuell, setFromStammdaten, clear }
})
