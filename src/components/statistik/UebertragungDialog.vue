<template>
  <Dialog
    :visible="schulnummer !== null"
    modal
    :header="`Daten in die Statistik-Datenbank ${schulnummer ?? ''} übertragen`"
    :style="{ width: '46rem' }"
    :closable="!laeuft"
    :close-on-escape="!laeuft"
    @update:visible="v => !v && schliessen()"
  >
    <form class="formular" autocomplete="off" @submit.prevent="plan ? starten() : pruefen()">
      <p class="text">
        Übertragen werden Grundgerüst, Lehrkräfte, Klassen, Kurse, Schüler und Unterricht. Die gemeinsame Datenbank wird
        nur gelesen.
      </p>

      <div v-if="!ergebnis" class="feld">
        <label for="ueb-kennwort">Kennwort des SVWS-Benutzers {{ ADMIN_BENUTZER }}</label>
        <Password id="ueb-kennwort" v-model="kennwort" :feedback="false" toggle-mask autocomplete="new-password" :disabled="laeuft || !!plan" />
      </div>

      <Message v-if="fehler" severity="error" :closable="false">{{ fehler }}</Message>

      <template v-if="plan && !ergebnis">
        <Message v-for="s in plan.sperren" :key="s" severity="error" :closable="false">{{ s }}</Message>
        <Message v-for="w in plan.warnungen" :key="w" severity="warn" :closable="false">{{ w }}</Message>
        <dl class="zahlen">
          <dt>Schüler</dt><dd>{{ plan.schueler.length }}</dd>
          <dt>Klassen (beide Abschnitte)</dt><dd>{{ plan.klassen.length }}</dd>
          <dt>Lehrkräfte</dt><dd>{{ plan.lehrer.length }}, davon {{ fremde }} mit anderer Stammschule</dd>
          <dt>Kurse</dt><dd>{{ plan.einheiten.filter(e => e.kurs).length }}</dd>
          <dt>Leistungsdaten</dt><dd>{{ plan.anzahlLeistungen }}</dd>
          <dt>Gemischter Unterricht</dt><dd>{{ gemischte }} Einheiten, Lehrerstunden werden aufgeteilt</dd>
        </dl>
        <Message v-if="plan.ausgelassen.length" severity="warn" :closable="false">
          {{ plan.ausgelassen.length }} Schüler haben keine eindeutige Stammschule und werden in keine Statistik-Datenbank
          übertragen:
          <ul class="liste">
            <li v-for="s in plan.ausgelassen" :key="`${s.abschnitt}${s.id}`">
              {{ s.nachname }}, {{ s.vorname }} ({{ s.klasse }}) – {{ s.zuordnung === 'offen' ? 'kein Vermerk' : `mehrdeutig: ${s.schulnummern.join(', ')}` }}
            </li>
          </ul>
        </Message>
        <label v-if="plan.ausgelassen.length && !plan.sperren.length" class="bestaetigung">
          <Checkbox v-model="bestaetigt" binary :disabled="laeuft" />
          <span>Diese {{ plan.ausgelassen.length }} Schüler auslassen und trotzdem übertragen.</span>
        </label>
      </template>

      <div v-if="fortschritt" class="fortschritt">
        <span>{{ fortschritt.schritt }} {{ fortschritt.gesamt > 1 ? `(${fortschritt.fertig} von ${fortschritt.gesamt})` : '' }}</span>
        <ProgressBar :value="Math.round(100 * fortschritt.fertig / Math.max(1, fortschritt.gesamt))" />
      </div>

      <template v-if="ergebnis">
        <Message :severity="anzahlFehler ? 'error' : 'success'" :closable="false">
          {{ anzahlFehler ? `Übertragen mit ${anzahlFehler} Fehlern.` : 'Ohne Fehler übertragen.' }}
        </Message>
        <dl class="zahlen">
          <dt>Schüler</dt><dd>{{ ergebnis.anzahl.schueler }} von {{ ergebnis.soll.schueler }}</dd>
          <dt>Klassen</dt><dd>{{ ergebnis.anzahl.klassen }} von {{ ergebnis.soll.klassen }}</dd>
          <dt>Lehrkräfte</dt><dd>{{ ergebnis.anzahl.lehrer }} von {{ ergebnis.soll.lehrer }}</dd>
          <dt>Kurse</dt><dd>{{ ergebnis.anzahl.kurse }} von {{ ergebnis.soll.kurse }}</dd>
          <dt>Leistungsdaten</dt><dd>{{ ergebnis.anzahl.leistungen }} von {{ ergebnis.soll.leistungen }}</dd>
        </dl>
        <ul v-if="ergebnis.protokoll.length" class="liste protokoll">
          <li v-for="(p, i) in ergebnis.protokoll" :key="i" :class="p.art">{{ p.bereich }}: {{ p.text }}</li>
        </ul>
      </template>

      <div class="aktionen">
        <Button type="button" :label="ergebnis ? 'Schließen' : 'Abbrechen'" text :disabled="laeuft" @click="schliessen" />
        <Button v-if="ergebnis" type="button" label="Protokoll speichern" icon="pi pi-download" severity="secondary" @click="speichereProtokoll" />
        <Button v-else-if="!plan" type="submit" label="Prüfen" icon="pi pi-search" :loading="laeuft" :disabled="!kennwort" />
        <Button
          v-else
          type="submit"
          label="Übertragen"
          icon="pi pi-upload"
          :loading="laeuft"
          :disabled="plan.sperren.length > 0 || (plan.ausgelassen.length > 0 && !bestaetigt)"
        />
      </div>
    </form>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { isAxiosError } from 'axios'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import Password from 'primevue/password'
import ProgressBar from 'primevue/progressbar'
import { createZugangsClient, getApiClient } from '@/services/apiClient'
import { ADMIN_BENUTZER } from '@/services/statistikDb'
import { istGemischt } from '@/services/unterrichtPlan'
import {
  axiosApi, ladeQuelldaten, planeUebertragung, uebertrage,
  type Api, type Ergebnis, type Fortschritt, type Plan, type Quelldaten,
} from '@/services/uebertragung'
import { useAuthStore } from '@/stores/auth'
import { useEinstellungenStore } from '@/stores/einstellungen'
import { useSchuljahresabschnittStore } from '@/stores/schuljahresabschnitt'

/** Schulnummer des Ziels; null = geschlossen */
const props = defineProps<{ schulnummer: string | null }>()
const emit = defineEmits<{ schliessen: [] }>()

const auth = useAuthStore()
const einstellungen = useEinstellungenStore()
const abschnitte = useSchuljahresabschnittStore()

const kennwort = ref('')
const plan = shallowRef<Plan | null>(null)
const ergebnis = shallowRef<Ergebnis | null>(null)
const fortschritt = ref<Fortschritt | null>(null)
const fehler = ref('')
const bestaetigt = ref(false)
const laeuft = ref(false)
let daten: Quelldaten | null = null
let quelle: Api
let ziel: Api

const fremde = computed(() => plan.value?.lehrer.filter(l => !l.istStammschule).length ?? 0)
const gemischte = computed(() => plan.value?.einheiten.filter(istGemischt).length ?? 0)
const anzahlFehler = computed(() => ergebnis.value?.protokoll.filter(p => p.art === 'fehler').length ?? 0)

watch(() => props.schulnummer, () => {
  kennwort.value = ''
  plan.value = null
  ergebnis.value = null
  fortschritt.value = null
  fehler.value = ''
  bestaetigt.value = false
  daten = null
})

function schliessen() {
  if (!laeuft.value) emit('schliessen')
}

function fehlertext(e: unknown): string {
  if (isAxiosError(e)) {
    if (e.response?.status === 401) return `Die Anmeldung wurde abgelehnt. Bitte das Kennwort von ${ADMIN_BENUTZER} prüfen.`
    if (!e.response) return 'Der SVWS-Server ist nicht erreichbar.'
    return `Der Server meldet HTTP ${e.response.status}.`
  }
  return e instanceof Error ? e.message : String(e)
}

async function pruefen() {
  const sn = props.schulnummer
  if (!sn || !kennwort.value) return
  laeuft.value = true
  fehler.value = ''
  try {
    const idAktuell = abschnitte.aktuell?.id
    if (idAktuell === undefined) throw new Error('Kein aktueller Schuljahresabschnitt.')
    quelle = axiosApi(getApiClient())
    ziel = axiosApi(createZugangsClient(auth.baseUrl, ADMIN_BENUTZER, kennwort.value), `/db/${sn}`)
    await ziel.get('/schule/stammdaten') // Kennwort prüfen, bevor alles gelesen wird
    fortschritt.value = { schritt: 'Gemeinsame Datenbank lesen', fertig: 0, gesamt: 1 }
    daten = await ladeQuelldaten(quelle, einstellungen.schulnummern ?? [], idAktuell, abschnitte.vorabschnitt?.id ?? null,
      f => { fortschritt.value = f })
    plan.value = await planeUebertragung(daten, ziel, sn)
  } catch (e) {
    console.error('[uebertragung/pruefen]', e)
    fehler.value = fehlertext(e)
  } finally {
    fortschritt.value = null
    laeuft.value = false
  }
}

async function starten() {
  if (!plan.value || !daten) return
  laeuft.value = true
  fehler.value = ''
  try {
    ergebnis.value = await uebertrage(daten, plan.value, quelle, ziel, f => { fortschritt.value = f })
    kennwort.value = ''
  } catch (e) {
    console.error('[uebertragung]', e)
    fehler.value = `Die Übertragung wurde abgebrochen: ${fehlertext(e)} Bitte die Statistik-Datenbank neu anlegen und erneut übertragen.`
    plan.value = null
  } finally {
    fortschritt.value = null
    laeuft.value = false
  }
}

function speichereProtokoll() {
  const e = ergebnis.value
  if (!e) return
  const zeilen = [
    `ASD-Split – Übertragung nach ${props.schulnummer}, ${new Date().toLocaleString('de-DE')}`,
    `Schüler ${e.anzahl.schueler}/${e.soll.schueler}, Klassen ${e.anzahl.klassen}/${e.soll.klassen}, Lehrkräfte ${e.anzahl.lehrer}/${e.soll.lehrer}, ` +
      `Kurse ${e.anzahl.kurse}/${e.soll.kurse}, Leistungsdaten ${e.anzahl.leistungen}/${e.soll.leistungen}`,
    ...e.protokoll.map(p => `${p.art.toUpperCase()} ${p.bereich}: ${p.text}`),
  ]
  const url = URL.createObjectURL(new Blob([zeilen.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${props.schulnummer}_uebertragung.txt`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
</script>

<style scoped>
.formular { display: flex; flex-direction: column; gap: 0.8rem; }
.text { margin: 0; color: var(--p-text-muted-color); font-size: 0.9rem; }
.feld { display: grid; grid-template-columns: 16rem 1fr; align-items: center; gap: 0.75rem; }
.feld :deep(input), .feld :deep(.p-password) { width: 100%; }
.zahlen { display: grid; grid-template-columns: auto 1fr; gap: 0.3rem 1rem; margin: 0; }
.zahlen dt { color: var(--p-text-muted-color); }
.zahlen dd { margin: 0; font-variant-numeric: tabular-nums; }
.liste { margin: 0.4rem 0 0; padding-left: 1.1rem; }
.protokoll { max-height: 16rem; overflow: auto; font-size: 0.85rem; }
.protokoll .fehler { color: #dc2626; }
.bestaetigung { display: flex; align-items: flex-start; gap: 0.5rem; font-size: 0.9rem; }
.fortschritt { display: flex; flex-direction: column; gap: 0.3rem; }
.aktionen { display: flex; justify-content: flex-end; gap: 0.5rem; }
</style>
