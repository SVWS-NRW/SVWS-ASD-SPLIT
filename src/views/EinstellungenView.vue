<template>
  <div class="page">
    <div class="toolbar">
      <Button icon="pi pi-arrow-left" text title="Zurück zum Dashboard" @click="router.push({ name: 'dashboard' })" />
      <span class="toolbar-title">Einstellungen</span>
      <div class="toolbar-sep" />
      <Button icon="pi pi-refresh" text title="Neu laden" :loading="store.laedt" @click="laden(true)" />
      <ThemeToggle />
    </div>

    <div v-if="store.laedt && !store.geladen" class="status-hint"><i class="pi pi-spin pi-spinner" /> Lade Einstellungen…</div>

    <section v-else-if="store.geladen" class="karte">
      <h2 class="karte-titel">Schulnummern für die Statistik</h2>
      <p class="karte-text">
        Für jede dieser Schulnummern wird eine eigene Statistik-Datenbank erzeugt. Die Liste wird in der
        gemeinsamen Datenbank <strong>{{ auth.schema }}</strong> als globale Einstellung gespeichert und gilt damit
        für alle Benutzer.
      </p>

      <Message v-if="store.schulnummern === null" severity="info" :closable="false">
        Es sind noch keine Schulnummern gespeichert.
        <template v-if="store.vermerkSchulnummern.length">
          Vorgeschlagen sind die Schulnummern der Stammschul-Vermerkarten.
        </template>
      </Message>

      <table class="tabelle">
        <thead>
          <tr>
            <th>Schulnummer</th>
            <th>Kürzel</th>
            <th>Schule (Katalog Schulen)</th>
            <th>Vermerkart</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="sn in liste" :key="sn">
            <td class="td-name">{{ sn }}</td>
            <td>{{ store.katalogEintrag(sn)?.kuerzel ?? '–' }}</td>
            <td>
              <template v-if="store.katalogEintrag(sn)">{{ store.katalogEintrag(sn)?.kurzbezeichnung }}</template>
              <span v-else class="warn-text">nicht im Katalog Schulen</span>
            </td>
            <td>
              <span v-if="store.vermerkSchulnummern.includes(sn)" class="ok-text"><i class="pi pi-check" /> vorhanden</span>
              <span v-else class="warn-text"><i class="pi pi-exclamation-triangle" /> fehlt – Schüler können nicht zugeordnet werden (ADR 0015)</span>
            </td>
            <td class="td-aktion">
              <Button icon="pi pi-trash" text severity="danger" :title="`${sn} entfernen`" @click="entfernen(sn)" />
            </td>
          </tr>
          <tr v-if="liste.length === 0">
            <td colspan="5" class="td-empty">Keine Schulnummern eingetragen.</td>
          </tr>
        </tbody>
      </table>

      <form class="hinzufuegen" @submit.prevent="hinzufuegen">
        <InputText v-model="neu" placeholder="Schulnummer (6 Ziffern)" maxlength="6" class="eingabe" />
        <Button type="submit" icon="pi pi-plus" label="Hinzufügen" outlined :disabled="!istSchulnummer(neu) || liste.includes(neu.trim())" />
        <Button
          v-if="fehlendeAusVermerken.length"
          type="button"
          icon="pi pi-download"
          :label="`Aus Vermerkarten übernehmen (${fehlendeAusVermerken.join(', ')})`"
          text
          @click="liste = normalisiereSchulnummern([...liste, ...fehlendeAusVermerken])"
        />
      </form>

      <Message v-if="liste.length === 1" severity="warn" :closable="false">Für eine Aufteilung sind mindestens zwei Schulnummern nötig.</Message>
      <Message v-if="liste.length > 3" severity="warn" :closable="false">Vorgesehen sind zwei, selten drei Schulnummern (ADR 0003).</Message>

      <div class="aktionen">
        <Button label="Speichern" icon="pi pi-save" :disabled="!geaendert" :loading="speichert" @click="speichern" />
        <Button v-if="geaendert" label="Verwerfen" text @click="zuruecksetzen" />
        <span v-if="geaendert" class="hinweis">ungespeicherte Änderungen</span>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import ThemeToggle from '@/components/ThemeToggle.vue'
import { useAuthStore } from '@/stores/auth'
import { useEinstellungenStore } from '@/stores/einstellungen'
import { useZuordnungStore } from '@/stores/zuordnung'
import { istSchulnummer, normalisiereSchulnummern } from '@/services/statistikDb'
import { useErrorService } from '@/services/errorService'

const router = useRouter()
const auth = useAuthStore()
const store = useEinstellungenStore()
const { reportError, reportInfo } = useErrorService()

const liste = ref<string[]>([])
const neu = ref('')
const speichert = ref(false)

const gespeichert = computed(() => store.schulnummern ?? [])
const geaendert = computed(() => store.schulnummern === null ? liste.value.length > 0 : liste.value.join() !== gespeichert.value.join())
const fehlendeAusVermerken = computed(() => store.vermerkSchulnummern.filter(sn => !liste.value.includes(sn)))

function zuruecksetzen() {
  liste.value = store.schulnummern ?? [...store.vermerkSchulnummern]
}

async function laden(neuLaden = false) {
  try {
    await store.laden(neuLaden)
    zuruecksetzen()
  } catch (e) {
    reportError(e, 'einstellungen/laden')
  }
}

function hinzufuegen() {
  if (!istSchulnummer(neu.value)) return
  liste.value = normalisiereSchulnummern([...liste.value, neu.value])
  neu.value = ''
}

function entfernen(sn: string) {
  liste.value = liste.value.filter(x => x !== sn)
}

async function speichern() {
  speichert.value = true
  try {
    await store.speichern(liste.value)
    liste.value = [...gespeichert.value]
    useZuordnungStore().clear() // Farben und Zuordnung neu aufbauen
    reportInfo('Schulnummern gespeichert.')
  } catch (e) {
    reportError(e, 'einstellungen/speichern')
  } finally {
    speichert.value = false
  }
}

onMounted(() => laden())
</script>

<style scoped>
.page { padding: 0.5rem 0.75rem 1.5rem; display: flex; flex-direction: column; gap: 0.75rem; }
.toolbar { display: flex; align-items: center; gap: 0.5rem; }
.toolbar-title { font-size: 1.35rem; font-weight: 600; }
.toolbar-sep { flex: 1; }
.toolbar :deep(.theme-btn) { width: 2.5rem; height: 2.5rem; font-size: 1rem; }
.status-hint { display: flex; align-items: center; gap: 0.5rem; color: var(--p-text-muted-color); }
.karte {
  max-width: 60rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  padding: 1.25rem 1.5rem;
  border-radius: 0.75rem;
  border: 1px solid var(--p-content-border-color);
  background: var(--p-content-background);
}
.karte-titel { margin: 0; font-size: 1.15rem; }
.karte-text { margin: 0; color: var(--p-text-muted-color); }
.tabelle { border-collapse: collapse; width: 100%; }
.tabelle th { text-align: left; font-weight: 500; color: var(--p-text-muted-color); padding: 0.4rem 0.6rem; border-bottom: 1px solid var(--p-content-border-color); }
.tabelle td { padding: 0.4rem 0.6rem; border-bottom: 1px solid var(--p-content-border-color); }
.td-name { font-weight: 600; font-variant-numeric: tabular-nums; }
.td-aktion { width: 3rem; text-align: right; }
.td-empty { text-align: center; color: var(--p-text-muted-color); font-style: italic; padding: 1rem; }
.ok-text { color: var(--accent); font-weight: 600; }
.warn-text { color: var(--split-offen); font-weight: 600; }
.hinzufuegen { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
.eingabe { width: 14rem; }
.aktionen { display: flex; align-items: center; gap: 0.75rem; }
.hinweis { color: var(--split-offen); font-size: 0.9rem; }
</style>
