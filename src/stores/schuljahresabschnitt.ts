import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import type { Schuljahresabschnitt, Schulstammdaten } from '@/models/Schule'

export const useSchuljahresabschnittStore = defineStore('schuljahresabschnitt', () => {
  const abschnitte = ref<Schuljahresabschnitt[]>([])
  const aktuellId = ref<number | null>(null)

  const aktuell = computed(() =>
    abschnitte.value.find(a => a.id === aktuellId.value) ?? null
  )

  /** Letzter Abschnitt vor dem aktuellen (ADR 0016): verknüpfter Vorgänger, sonst der zeitlich davor */
  const vorabschnitt = computed(() => {
    const a = aktuell.value
    if (!a) return null
    const verknuepft = abschnitte.value.find(x => x.id === a.idVorigerAbschnitt)
    if (verknuepft) return verknuepft
    const schluessel = (x: Schuljahresabschnitt) => x.schuljahr * 10 + x.abschnitt
    return [...abschnitte.value]
      .filter(x => schluessel(x) < schluessel(a))
      .sort((x, y) => schluessel(y) - schluessel(x))[0] ?? null
  })

  function setFromStammdaten(stammdaten: Schulstammdaten): void {
    abschnitte.value = stammdaten.abschnitte.map(a => ({
      id: a.id,
      schuljahr: a.schuljahr,
      abschnitt: a.abschnitt,
      bezeichnung: `${a.schuljahr}/${a.schuljahr + 1} · ${a.abschnitt}. Halbjahr`,
      istAktuell: a.id === stammdaten.idSchuljahresabschnitt,
      idVorigerAbschnitt: a.idVorigerAbschnitt,
    }))
    aktuellId.value = stammdaten.idSchuljahresabschnitt
  }

  function clear(): void {
    abschnitte.value = []
    aktuellId.value = null
  }

  return { abschnitte, aktuellId, aktuell, vorabschnitt, setFromStammdaten, clear }
})
