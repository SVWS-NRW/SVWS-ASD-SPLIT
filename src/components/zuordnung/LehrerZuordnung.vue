<template>
  <div class="reiter">
    <div v-if="store.laedtLehrer" class="lade-status">
      <span><i class="pi pi-spin pi-spinner" /> {{ store.fortschritt?.schritt ?? 'Lade Lehrkräfte' }}…</span>
      <ProgressBar
        v-if="store.fortschritt"
        :value="Math.round(100 * store.fortschritt.fertig / Math.max(1, store.fortschritt.gesamt))"
        class="lade-balken"
      />
      <span v-if="store.fortschritt" class="tabelle-info">{{ store.fortschritt.fertig }} / {{ store.fortschritt.gesamt }}</span>
    </div>

    <Message v-else-if="store.fehlerLehrer" severity="error" :closable="false">{{ store.fehlerLehrer }}</Message>

    <template v-else-if="store.lehrerGeladen">
      <!-- Kacheln je Stammschule -->
      <div class="kacheln">
        <button
          v-for="k in kacheln"
          :key="k.s.schulnummer"
          type="button"
          class="kachel"
          :class="{ 'kachel--aktiv': filterStamm === k.s.schulnummer }"
          :style="{ '--kachel-farbe': `var(--split-schule-${k.s.farbe})` }"
          @click="toggleStamm(k.s.schulnummer)"
        >
          <span class="kachel-kopf">
            <SchulnummerMarke :stammschule="k.s" />
            <span class="kachel-nummer">{{ k.s.schulnummer }}</span>
            <span v-if="filterStamm === k.s.schulnummer" class="kachel-filter" title="Erneut klicken, um den Filter zu lösen"><i class="pi pi-filter-fill" /> Filter aktiv <i class="pi pi-times" /></span>
          </span>
          <span class="kachel-zahl">{{ k.anzahl }}</span>
          <span class="kachel-sub">Lehrkräfte mit dieser Stammschule, davon {{ k.teilzeit }} in Teilzeit</span>
          <span class="kachel-sub">Pflichtstundensoll gesamt {{ formatStunden(k.soll) }} Std.</span>
          <span class="kachel-sub kachel-abordnung" :class="{ 'kachel-abordnung--null': k.abgeordnet === 0 }">
            <i class="pi pi-arrow-right-arrow-left" />
            {{ k.abgeordnet }} mit Teilabordnung ({{ formatStunden(k.abordnungsstunden) }} Std.)
          </span>
        </button>
        <button
          type="button"
          class="kachel kachel--warn"
          :class="{ 'kachel--aktiv': ansicht === 'hinweise', 'kachel--ok': mitHinweisen === 0 }"
          @click="toggleHinweise"
        >
          <span class="kachel-kopf"><i :class="mitHinweisen === 0 ? 'pi pi-check-circle' : 'pi pi-exclamation-triangle'" /> Hinweise <span v-if="ansicht === 'hinweise'" class="kachel-filter" title="Erneut klicken, um den Filter zu lösen"><i class="pi pi-filter-fill" /> Filter aktiv <i class="pi pi-times" /></span></span>
          <span class="kachel-bez">Stammschule, Einsatzstatus und Unterricht passen nicht zusammen</span>
          <span class="kachel-zahl">{{ mitHinweisen }}</span>
          <span class="kachel-sub">Lehrkräfte</span>
        </button>
      </div>

      <!-- Abordnungsmatrix -->
      <section class="block">
        <h2 class="block-titel">Einsatz nach Stammschule</h2>
        <p class="block-hinweis">
          Unterrichtsstunden (Wochenstunden) der Lehrkräfte je Stammschule, verteilt auf die Schulnummern ihrer Schüler.
          Felder außerhalb der Diagonale sind <strong>Teilabordnungen</strong>. Die Stunden einer Unterrichtseinheit
          werden rechnerisch nach der Schülerzahl aufgeteilt, die verbindliche Aufteilung folgt später (ADR 0018).
        </p>
        <div class="table-wrapper">
          <table class="tabelle tabelle--matrix">
            <thead>
              <tr>
                <th>Stammschule ↓ · Einsatz an →</th>
                <th v-for="s in store.stammschulen" :key="s.schulnummer"><SchulnummerMarke :stammschule="s" /></th>
                <th v-if="hatOffeneStunden">ohne eindeutige Stammschule</th>
                <th>Summe</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="z in matrixZeilen" :key="z.stamm">
                <td><SchulnummerMarke :stammschule="store.stammschuleZu(z.stamm)" :ersatz="z.stamm === 'offen' ? 'Stammschule fehlt/unbekannt' : z.stamm" /></td>
                <td
                  v-for="s in store.stammschulen"
                  :key="s.schulnummer"
                  class="td-zelle"
                  :class="{ 'td-abordnung': z.stamm !== s.schulnummer && z.zellen[s.schulnummer] }"
                >
                  <template v-if="z.zellen[s.schulnummer]">
                    <span class="zelle-std">{{ formatStunden(z.zellen[s.schulnummer].stunden) }} Std.</span>
                    <span class="zelle-lkr">{{ z.zellen[s.schulnummer].lehrkraefte }} Lehrkräfte</span>
                  </template>
                </td>
                <td v-if="hatOffeneStunden" class="td-zelle td-warn">
                  <template v-if="z.zellen.offen">{{ formatStunden(z.zellen.offen.stunden) }} Std.</template>
                </td>
                <td class="td-zahl td-summe">{{ formatStunden(z.summe) }} Std.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Liste -->
      <section ref="liste" class="block">
        <div class="liste-kopf">
          <h2 class="block-titel">Lehrkräfte</h2>
          <span class="tabelle-info">{{ gefiltert.length }} von {{ store.lehrer.length }}</span>
          <div class="toolbar-sep" />
          <SelectButton v-model="ansicht" :options="ansichtOptionen" option-label="label" option-value="value" :allow-empty="false" />
          <Select v-model="filterStamm" :options="stammOptionen" option-label="label" option-value="value" placeholder="Alle Stammschulen" show-clear class="filter" />
          <IconField>
            <InputIcon class="pi pi-search" />
            <InputText v-model="suche" placeholder="Kürzel oder Name" class="suche" />
          </IconField>
        </div>
        <FilterChips :filter="aktiveFilter" @loesen="loeseFilter" @alle-loesen="alleFilterLoesen" />
        <div class="table-wrapper table-wrapper--liste">
          <table class="tabelle">
            <thead>
              <tr>
                <th class="th-auf" />
                <th>Kürzel</th>
                <th>Name</th>
                <th>Stammschule</th>
                <th title="Einsatzstatus (ASD)">Einsatz</th>
                <th>Soll</th>
                <th class="th-balken">Unterricht je Schulnummer (Std.)</th>
                <th>Teilabordnung</th>
                <th class="th-hinweis" />
              </tr>
            </thead>
            <tbody>
              <template v-for="l in gefiltert" :key="l.id">
                <tr class="tr-klick" :class="{ 'tr-abordnung': l.abordnungen.length > 0 }" @click="umschalten(l.id)">
                  <td class="td-auf"><i :class="offen.has(l.id) ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" /></td>
                  <td class="td-name">{{ l.kuerzel }}</td>
                  <td>{{ l.nachname }}, {{ l.vorname }}</td>
                  <td>
                    <SchulnummerMarke :stammschule="store.stammschuleZu(l.stammschulnummer)" :ersatz="l.stammschulnummer ?? 'fehlt'" />
                  </td>
                  <td :title="l.einsatzstatus?.text ?? 'kein Einsatzstatus'" class="td-einsatz">{{ l.einsatzstatus?.kuerzel ?? '–' }}</td>
                  <td class="td-zahl">
                    {{ l.pflichtstundensoll != null ? formatStunden(l.pflichtstundensoll) : '–' }}
                    <span v-if="l.istTeilzeit" class="tz" title="Teilzeit">TZ</span>
                  </td>
                  <td class="td-balken">
                    <StundenBalken v-if="l.stundenGesamt > 0" :stunden="l.stundenJeSchulnummer" :stammschulen="store.stammschulen" />
                    <span v-else class="td-muted">kein Unterricht</span>
                  </td>
                  <td>
                    <span v-for="a in l.abordnungen" :key="a.schulnummer" class="abordnung">
                      <i class="pi pi-arrow-right" />
                      <SchulnummerMarke :stammschule="store.stammschuleZu(a.schulnummer)" />
                      {{ formatStunden(a.stunden) }} Std.
                    </span>
                  </td>
                  <td class="td-hinweis">
                    <i v-if="l.hinweise.length" v-tooltip.left="l.hinweise.join('\n')" class="pi pi-exclamation-triangle warn-icon" />
                  </td>
                </tr>
                <tr v-if="offen.has(l.id)" class="tr-details">
                  <td />
                  <td colspan="8">
                    <ul v-if="l.hinweise.length" class="hinweis-liste">
                      <li v-for="h in l.hinweise" :key="h"><i class="pi pi-exclamation-triangle" /> {{ h }}</li>
                    </ul>
                    <table v-if="l.einheiten.length" class="tabelle tabelle--details">
                      <thead>
                        <tr>
                          <th>Unterricht</th>
                          <th>Art</th>
                          <th>Std.</th>
                          <th>Schüler je Schulnummer</th>
                          <th>rechnerisch je Schulnummer</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="e in l.einheiten" :key="e.schluessel" :class="{ 'tr-gemischt': istGemischt(e) }">
                          <td class="td-name">{{ e.bezeichnung }}</td>
                          <td class="td-muted">{{ e.art === 'kurs' ? `Kurs ${e.fach}` : 'Klassenunterricht' }}</td>
                          <td class="td-zahl">{{ formatStunden(e.wochenstunden) }}</td>
                          <td>
                            <span class="marken">
                              <span v-for="[sn, n] in sortiert(e.schuelerJeSchulnummer)" :key="sn" class="marke-zahl">
                                <SchulnummerMarke :stammschule="store.stammschuleZu(sn)" :ersatz="sn" /> {{ n }}
                              </span>
                            </span>
                          </td>
                          <td>
                            <span class="marken">
                              <span v-for="[sn, h] in sortiert(e.stundenJeSchulnummer)" :key="sn" class="marke-zahl">
                                <SchulnummerMarke :stammschule="store.stammschuleZu(sn)" :ersatz="sn" /> {{ formatStunden(h) }}
                              </span>
                            </span>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                    <p v-else class="td-muted">Kein Unterricht im aktuellen Abschnitt.</p>
                  </td>
                </tr>
              </template>
              <tr v-if="gefiltert.length === 0">
                <td colspan="9" class="td-empty">Keine Lehrkräfte für diesen Filter gefunden.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import InputText from 'primevue/inputtext'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import Message from 'primevue/message'
import ProgressBar from 'primevue/progressbar'
import SchulnummerMarke from './SchulnummerMarke.vue'
import FilterChips, { type AktiverFilter } from './FilterChips.vue'
import StundenBalken from './StundenBalken.vue'
import { useZuordnungStore } from '@/stores/zuordnung'
import { abordnungsMatrix, formatStunden, istGemischt } from '@/services/zuordnung'
import { OHNE_ZUORDNUNG } from '@/models/Zuordnung'

const store = useZuordnungStore()

const kacheln = computed(() => store.stammschulen.map(s => {
  const liste = store.lehrer.filter(l => l.stammschulnummer === s.schulnummer)
  const abgeordnet = liste.filter(l => l.abordnungen.length > 0)
  return {
    s,
    anzahl: liste.length,
    teilzeit: liste.filter(l => l.istTeilzeit).length,
    soll: liste.reduce((n, l) => n + (l.pflichtstundensoll ?? 0), 0),
    abgeordnet: abgeordnet.length,
    abordnungsstunden: abgeordnet.reduce((n, l) => n + l.abordnungen.reduce((m, a) => m + a.stunden, 0), 0),
  }
}))

const mitHinweisen = computed(() => store.lehrer.filter(l => l.hinweise.length > 0).length)

// ── Abordnungsmatrix ─────────────────────────────────────────────────────────

const matrixZeilen = computed(() => {
  const m = abordnungsMatrix(store.lehrer)
  const reihenfolge = [...store.schulnummern, ...[...m.keys()].filter(k => !store.schulnummern.includes(k))]
  return reihenfolge.filter(stamm => m.has(stamm)).map(stamm => {
    const zellen = Object.fromEntries(m.get(stamm)!)
    return { stamm, zellen, summe: Object.values(zellen).reduce((n, z) => n + z.stunden, 0) }
  })
})
const hatOffeneStunden = computed(() => matrixZeilen.value.some(z => z.zellen[OHNE_ZUORDNUNG]))

// ── Liste ────────────────────────────────────────────────────────────────────

const ansicht = ref<'alle' | 'abordnung' | 'hinweise'>('alle')
const ansichtOptionen = [
  { label: 'Alle', value: 'alle' },
  { label: 'Teilabordnungen', value: 'abordnung' },
  { label: 'Hinweise', value: 'hinweise' },
]
const filterStamm = ref<string | null>(null)
const stammOptionen = computed(() => [
  ...store.stammschulen.map(s => ({ label: `${s.kuerzel ?? s.schulnummer} (${s.schulnummer})`, value: s.schulnummer })),
])
const suche = ref('')

const gefiltert = computed(() => {
  const q = suche.value.trim().toLowerCase()
  return store.lehrer.filter(l =>
    (ansicht.value === 'alle' || (ansicht.value === 'abordnung' ? l.abordnungen.length > 0 : l.hinweise.length > 0))
    && (!filterStamm.value || l.stammschulnummer === filterStamm.value)
    && (!q || `${l.kuerzel} ${l.nachname} ${l.vorname}`.toLowerCase().includes(q)))
})

// ── Kacheln als Filter ─────────────────────────────────────────────────────

const liste = ref<HTMLElement | null>(null)
const zeigeListe = () => nextTick(() => liste.value?.scrollIntoView({ behavior: 'smooth', block: 'start' }))

/** Kachel-Klick: Filter setzen und zur Liste springen, erneuter Klick löst ihn wieder */
function toggleStamm(schulnummer: string) {
  filterStamm.value = filterStamm.value === schulnummer ? null : schulnummer
  if (filterStamm.value) zeigeListe()
}
function toggleHinweise() {
  ansicht.value = ansicht.value === 'hinweise' ? 'alle' : 'hinweise'
  if (ansicht.value === 'hinweise') zeigeListe()
}

const aktiveFilter = computed<AktiverFilter[]>(() => {
  const f: AktiverFilter[] = []
  if (ansicht.value !== 'alle') f.push({ schluessel: 'ansicht', text: ansicht.value === 'abordnung' ? 'nur Teilabordnungen' : 'nur mit Hinweisen' })
  if (filterStamm.value) f.push({ schluessel: 'stamm', text: `Stammschule ${stammOptionen.value.find(o => o.value === filterStamm.value)?.label ?? filterStamm.value}` })
  if (suche.value.trim()) f.push({ schluessel: 'suche', text: `„${suche.value.trim()}“` })
  return f
})

function loeseFilter(schluessel: string) {
  if (schluessel === 'ansicht') ansicht.value = 'alle'
  if (schluessel === 'stamm') filterStamm.value = null
  if (schluessel === 'suche') suche.value = ''
}

function alleFilterLoesen() {
  for (const f of aktiveFilter.value) loeseFilter(f.schluessel)
}

const offen = ref(new Set<number>())
function umschalten(id: number) {
  const s = new Set(offen.value)
  if (s.has(id)) s.delete(id)
  else s.add(id)
  offen.value = s
}

function sortiert<T>(werte: Record<string, T>): [string, T][] {
  const pos = (sn: string) => { const i = store.schulnummern.indexOf(sn); return i < 0 ? 99 : i }
  return Object.entries(werte).sort((a, b) => pos(a[0]) - pos(b[0]))
}
</script>

<style scoped src="./zuordnung.css"></style>
