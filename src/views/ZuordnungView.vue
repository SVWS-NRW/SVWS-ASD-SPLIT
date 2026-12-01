<template>
  <div class="page">
    <div class="toolbar">
      <Button icon="pi pi-arrow-left" text title="Zurück zum Dashboard" @click="router.push({ name: 'dashboard' })" />
      <span class="toolbar-title">Stammschul-Zuordnung</span>
      <div class="toolbar-sep" />
      <span class="abschnitt-anzeige" title="Aktueller Schuljahresabschnitt der gemeinsamen Datenbank">
        {{ abschnittStore.aktuell?.bezeichnung ?? '–' }}
      </span>
      <Button
        icon="pi pi-refresh"
        text
        title="Neu laden"
        :loading="store.laedtSchueler || store.laedtLehrer"
        @click="neuLaden"
      />
      <ThemeToggle />
    </div>

    <div v-if="store.laedtSchueler && !store.schuelerGeladen" class="status-hint">
      <i class="pi pi-spin pi-spinner" /> Lade Schüler und Stammschul-Vermerke…
    </div>
    <Message v-else-if="store.fehlerSchueler" severity="error" :closable="false">{{ store.fehlerSchueler }}</Message>

    <Tabs v-else-if="store.schuelerGeladen" v-model:value="reiter">
      <TabList>
        <Tab value="schueler"><i class="pi pi-users" /> Schüler <span class="tab-zahl">{{ store.schueler.length }}</span></Tab>
        <Tab value="lehrer"><i class="pi pi-id-card" /> Lehrkräfte <span v-if="store.lehrerGeladen" class="tab-zahl">{{ store.lehrer.length }}</span></Tab>
      </TabList>
      <TabPanels>
        <TabPanel value="schueler"><SchuelerZuordnung /></TabPanel>
        <TabPanel value="lehrer"><LehrerZuordnung /></TabPanel>
      </TabPanels>
    </Tabs>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Message from 'primevue/message'
import Tabs from 'primevue/tabs'
import TabList from 'primevue/tablist'
import Tab from 'primevue/tab'
import TabPanels from 'primevue/tabpanels'
import TabPanel from 'primevue/tabpanel'
import ThemeToggle from '@/components/ThemeToggle.vue'
import SchuelerZuordnung from '@/components/zuordnung/SchuelerZuordnung.vue'
import LehrerZuordnung from '@/components/zuordnung/LehrerZuordnung.vue'
import { useZuordnungStore } from '@/stores/zuordnung'
import { useSchuljahresabschnittStore } from '@/stores/schuljahresabschnitt'
import { useErrorService } from '@/services/errorService'

const router = useRouter()
const store = useZuordnungStore()
const abschnittStore = useSchuljahresabschnittStore()
const { reportError } = useErrorService()

const reiter = ref<string | number>('schueler')

async function lade(aufgabe: () => Promise<void>, quelle: string) {
  try {
    await aufgabe()
  } catch (e) {
    reportError(e, quelle)
  }
}

onMounted(() => lade(() => store.ladeSchueler(), 'zuordnung/schueler'))

// Lehrkräfte erst beim Öffnen des Reiters laden (viele Einzelabfragen, ADR 0019)
watch(reiter, r => {
  if (r === 'lehrer') lade(() => store.ladeLehrer(), 'zuordnung/lehrer')
})

async function neuLaden() {
  await lade(() => store.ladeSchueler(true), 'zuordnung/schueler')
  if (reiter.value === 'lehrer') await lade(() => store.ladeLehrer(true), 'zuordnung/lehrer')
}
</script>

<style scoped>
.page {
  padding: 0.5rem 0.75rem 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-height: 100%;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.toolbar-title { font-size: 1.35rem; font-weight: 600; }
.toolbar-sep { flex: 1; }
.abschnitt-anzeige { font-size: 1.05rem; color: var(--p-text-muted-color); white-space: nowrap; }
.toolbar :deep(.theme-btn) { width: 2.5rem; height: 2.5rem; font-size: 1rem; }
.status-hint {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--p-text-muted-color);
  padding: 0.5rem 0;
}
:deep(.p-tabpanels) { background: transparent; padding: 0; }
:deep(.p-tablist-tab-list), :deep(.p-tablist-content) { background: transparent; }
:deep(.p-tab) { display: inline-flex; align-items: center; gap: 0.5rem; font-size: 1.05rem; }
.tab-zahl {
  font-size: 0.8rem;
  font-weight: 600;
  padding: 0 0.45rem;
  border-radius: 999px;
  background: var(--p-content-border-color);
  color: var(--app-ink);
}
</style>
