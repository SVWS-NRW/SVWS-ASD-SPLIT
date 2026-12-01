<template>
  <div class="reiter">
    <!-- Kacheln: je Schulnummer, offen, mehrdeutig -->
    <div class="kacheln">
      <button
        v-for="s in store.stammschulen"
        :key="s.schulnummer"
        type="button"
        class="kachel"
        :class="{ 'kachel--aktiv': filterZuordnung === s.schulnummer }"
        :style="{ '--kachel-farbe': `var(--split-schule-${s.farbe})` }"
        @click="toggleFilter(s.schulnummer)"
      >
        <span class="kachel-kopf">
          <SchulnummerMarke :stammschule="s" />
          <span class="kachel-nummer">{{ s.schulnummer }}</span>
          <span v-if="filterZuordnung === s.schulnummer" class="kachel-filter" title="Erneut klicken, um den Filter zu lösen"><i class="pi pi-filter-fill" /> Filter aktiv <i class="pi pi-times" /></span>
        </span>
        <span class="kachel-bez">{{ s.bezeichnung ?? 'nicht im Katalog Schulen' }}</span>
        <span class="kachel-zahl">{{ anzahl('aktuell', s.schulnummer) }}</span>
        <span class="kachel-sub">Schüler im aktuellen Abschnitt</span>
        <span v-if="abschnittStore.vorabschnitt" class="kachel-sub">
          + {{ anzahl('vorabschnitt', s.schulnummer) }} Abschluss/Abgang {{ vorabschnittKurz }}
        </span>
      </button>
      <button
        v-for="w in warnKacheln"
        :key="w.wert"
        type="button"
        class="kachel kachel--warn"
        :class="{ 'kachel--aktiv': filterZuordnung === w.wert, 'kachel--ok': w.anzahl === 0 }"
        @click="toggleFilter(w.wert)"
      >
        <span class="kachel-kopf"><i :class="w.anzahl === 0 ? 'pi pi-check-circle' : 'pi pi-exclamation-triangle'" /> {{ w.titel }} <span v-if="filterZuordnung === w.wert" class="kachel-filter" title="Erneut klicken, um den Filter zu lösen"><i class="pi pi-filter-fill" /> Filter aktiv <i class="pi pi-times" /></span></span>
        <span class="kachel-bez">{{ w.text }}</span>
        <span class="kachel-zahl">{{ w.anzahl }}</span>
        <span class="kachel-sub">{{ w.anzahl === 0 ? 'keine' : 'Übertragung gesperrt (ADR 0015)' }}</span>
      </button>
    </div>

    <Message v-if="store.stammschulen.length < 2" severity="warn" :closable="false">
      Es {{ store.stammschulen.length === 1 ? 'wurde nur eine Vermerkart' : 'wurden keine Vermerkarten' }} mit einer
      6-stelligen Schulnummer als Bezeichnung gefunden. Für jede Schulnummer muss es eine eigene Vermerkart geben,
      siehe ADR 0015.
    </Message>

    <!-- Übersicht nach Jahrgang -->
    <section class="block">
      <h2 class="block-titel">Übersicht nach Jahrgang</h2>
      <div class="table-wrapper">
        <table class="tabelle tabelle--matrix">
          <thead>
            <tr>
              <th>Jahrgang</th>
              <th v-for="s in store.stammschulen" :key="s.schulnummer"><SchulnummerMarke :stammschule="s" /></th>
              <th>offen</th>
              <th>mehrdeutig</th>
              <th>Summe</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="z in matrixAktuell" :key="z.bezeichnung">
              <td class="td-name">{{ z.bezeichnung }}</td>
              <td v-for="s in store.stammschulen" :key="s.schulnummer" class="td-zahl">{{ z.werte[s.schulnummer] || '' }}</td>
              <td class="td-zahl td-warn">{{ z.werte.offen || '' }}</td>
              <td class="td-zahl td-warn">{{ z.werte.mehrdeutig || '' }}</td>
              <td class="td-zahl td-summe">{{ z.summe }}</td>
            </tr>
            <tr class="tr-summe">
              <td>Aktueller Abschnitt</td>
              <td v-for="s in store.stammschulen" :key="s.schulnummer" class="td-zahl">{{ summe(matrixAktuell, s.schulnummer) }}</td>
              <td class="td-zahl">{{ summe(matrixAktuell, 'offen') }}</td>
              <td class="td-zahl">{{ summe(matrixAktuell, 'mehrdeutig') }}</td>
              <td class="td-zahl">{{ aktuelle.length }}</td>
            </tr>
            <tr v-if="abschnittStore.vorabschnitt" class="tr-vor">
              <td>Abschluss/Abgang {{ vorabschnittKurz }}</td>
              <td v-for="s in store.stammschulen" :key="s.schulnummer" class="td-zahl">{{ summe(matrixVor, s.schulnummer) }}</td>
              <td class="td-zahl">{{ summe(matrixVor, 'offen') }}</td>
              <td class="td-zahl">{{ summe(matrixVor, 'mehrdeutig') }}</td>
              <td class="td-zahl">{{ vorherige.length }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Liste -->
    <section ref="liste" class="block">
      <div class="liste-kopf">
        <h2 class="block-titel">Schüler</h2>
        <span class="tabelle-info">{{ gefiltert.length }} von {{ store.schueler.length }}</span>
        <div class="toolbar-sep" />
        <Select v-model="filterAbschnitt" :options="abschnittOptionen" option-label="label" option-value="value" class="filter" />
        <Select v-model="filterZuordnung" :options="zuordnungOptionen" option-label="label" option-value="value" placeholder="Alle Zuordnungen" show-clear class="filter" />
        <Select v-model="filterKlasse" :options="klassenOptionen" placeholder="Alle Klassen" show-clear class="filter filter--klein" />
        <IconField>
          <InputIcon class="pi pi-search" />
          <InputText v-model="suche" placeholder="Name" class="suche" />
        </IconField>
      </div>
      <FilterChips :filter="aktiveFilter" @loesen="loeseFilter" @alle-loesen="alleFilterLoesen" />
      <div class="table-wrapper table-wrapper--liste">
        <table class="tabelle">
          <thead>
            <tr>
              <th>Nachname</th>
              <th>Vorname</th>
              <th>Klasse</th>
              <th>Status</th>
              <th>Abschnitt</th>
              <th>Stammschule</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in gefiltert" :key="`${s.abschnitt}:${s.id}`" :class="{ 'tr-warn': s.zuordnung !== 'zugeordnet' }">
              <td class="td-name">{{ s.nachname }}</td>
              <td>{{ s.vorname }}</td>
              <td class="td-muted">{{ s.klasse }}</td>
              <td class="td-muted">{{ statusText(s.status) }}</td>
              <td class="td-muted">{{ s.abschnitt === 'aktuell' ? 'aktuell' : vorabschnittKurz }}</td>
              <td>
                <span class="marken">
                  <SchulnummerMarke
                    v-for="sn in s.schulnummern"
                    :key="sn"
                    :stammschule="store.stammschuleZu(sn)"
                  />
                  <SchulnummerMarke v-if="s.schulnummern.length === 0" :stammschule="null" ersatz="ohne Vermerk" />
                  <span v-if="s.zuordnung === 'mehrdeutig'" class="warn-text">mehrdeutig</span>
                </span>
              </td>
            </tr>
            <tr v-if="gefiltert.length === 0">
              <td colspan="6" class="td-empty">Keine Schüler für diesen Filter gefunden.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import Select from 'primevue/select'
import InputText from 'primevue/inputtext'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import Message from 'primevue/message'
import SchulnummerMarke from './SchulnummerMarke.vue'
import FilterChips, { type AktiverFilter } from './FilterChips.vue'
import { useZuordnungStore } from '@/stores/zuordnung'
import { useSchuljahresabschnittStore } from '@/stores/schuljahresabschnitt'
import { jahrgangsMatrix, type MatrixZeile } from '@/services/zuordnung'
import type { AbschnittArt, SchuelerZeile } from '@/models/Zuordnung'

const store = useZuordnungStore()
const abschnittStore = useSchuljahresabschnittStore()

const STATUS: Record<number, string> = {
  0: 'Neuaufnahme', 1: 'Warteliste', 2: 'aktiv', 3: 'beurlaubt', 6: 'extern', 8: 'Abschluss', 9: 'Abgang', 10: 'Ehemalige',
}
const statusText = (s: number | null) => (s != null ? STATUS[s] ?? `Status ${s}` : '–')

const vorabschnittKurz = computed(() => {
  const v = abschnittStore.vorabschnitt
  return v ? `${v.schuljahr}/${v.abschnitt}` : ''
})

const aktuelle = computed(() => store.schueler.filter(s => s.abschnitt === 'aktuell'))
const vorherige = computed(() => store.schueler.filter(s => s.abschnitt === 'vorabschnitt'))
const matrixAktuell = computed(() => jahrgangsMatrix(aktuelle.value))
const matrixVor = computed(() => jahrgangsMatrix(vorherige.value))

const zuordnungVon = (s: SchuelerZeile) => (s.zuordnung === 'zugeordnet' ? s.schulnummern[0] : s.zuordnung)
function anzahl(abschnitt: AbschnittArt, wert: string): number {
  return store.schueler.filter(s => s.abschnitt === abschnitt && zuordnungVon(s) === wert).length
}
function summe(matrix: MatrixZeile[], spalte: string): number | string {
  return matrix.reduce((n, z) => n + (z.werte[spalte] ?? 0), 0) || ''
}

const warnKacheln = computed(() => [
  { wert: 'offen', titel: 'offen', text: 'ohne Stammschul-Vermerk', anzahl: store.schueler.filter(s => s.zuordnung === 'offen').length },
  { wert: 'mehrdeutig', titel: 'mehrdeutig', text: 'Vermerke mehrerer Schulnummern', anzahl: store.schueler.filter(s => s.zuordnung === 'mehrdeutig').length },
])

// ── Filter ─────────────────────────────────────────────────────────────────

const filterAbschnitt = ref<'alle' | AbschnittArt>('alle')
const filterZuordnung = ref<string | null>(null)
const filterKlasse = ref<string | null>(null)
const suche = ref('')

const abschnittOptionen = computed(() => [
  { label: 'Alle Abschnitte', value: 'alle' },
  { label: `Aktueller Abschnitt (${abschnittStore.aktuell?.schuljahr ?? ''}/${abschnittStore.aktuell?.abschnitt ?? ''})`, value: 'aktuell' },
  ...(abschnittStore.vorabschnitt ? [{ label: `Abschluss/Abgang ${vorabschnittKurz.value}`, value: 'vorabschnitt' }] : []),
])
const zuordnungOptionen = computed(() => [
  ...store.stammschulen.map(s => ({ label: `${s.kuerzel ?? s.schulnummer} (${s.schulnummer})`, value: s.schulnummer })),
  { label: 'offen (ohne Vermerk)', value: 'offen' },
  { label: 'mehrdeutig', value: 'mehrdeutig' },
])
const klassenOptionen = computed(() =>
  [...new Set(store.schueler.map(s => s.klasse))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true })))

const liste = ref<HTMLElement | null>(null)

/** Kachel-Klick: Filter setzen und zur Liste springen, erneuter Klick löst ihn wieder */
function toggleFilter(wert: string) {
  filterZuordnung.value = filterZuordnung.value === wert ? null : wert
  if (filterZuordnung.value) nextTick(() => liste.value?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}

const aktiveFilter = computed<AktiverFilter[]>(() => {
  const f: AktiverFilter[] = []
  if (filterAbschnitt.value !== 'alle') f.push({ schluessel: 'abschnitt', text: abschnittOptionen.value.find(o => o.value === filterAbschnitt.value)?.label ?? filterAbschnitt.value })
  if (filterZuordnung.value) f.push({ schluessel: 'zuordnung', text: zuordnungOptionen.value.find(o => o.value === filterZuordnung.value)?.label ?? filterZuordnung.value })
  if (filterKlasse.value) f.push({ schluessel: 'klasse', text: `Klasse ${filterKlasse.value}` })
  if (suche.value.trim()) f.push({ schluessel: 'suche', text: `Name „${suche.value.trim()}“` })
  return f
})

function loeseFilter(schluessel: string) {
  if (schluessel === 'abschnitt') filterAbschnitt.value = 'alle'
  if (schluessel === 'zuordnung') filterZuordnung.value = null
  if (schluessel === 'klasse') filterKlasse.value = null
  if (schluessel === 'suche') suche.value = ''
}

function alleFilterLoesen() {
  for (const f of aktiveFilter.value) loeseFilter(f.schluessel)
}

const gefiltert = computed(() => {
  const q = suche.value.trim().toLowerCase()
  return store.schueler.filter(s =>
    (filterAbschnitt.value === 'alle' || s.abschnitt === filterAbschnitt.value)
    && (!filterZuordnung.value || zuordnungVon(s) === filterZuordnung.value)
    && (!filterKlasse.value || s.klasse === filterKlasse.value)
    && (!q || `${s.nachname} ${s.vorname}`.toLowerCase().includes(q)))
})
</script>

<style scoped src="./zuordnung.css"></style>
