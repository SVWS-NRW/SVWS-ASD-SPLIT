<template>
  <div class="connect-wrapper">
    <ThemeToggle class="connect-theme" />
    <div class="connect-card">
      <h1>SVWS ASD-Split</h1>
      <p class="version">v{{ version }}</p>
      <p class="subtitle">Anmeldung an der gemeinsamen Datenbank</p>

      <form @submit.prevent="handleConnect">
        <div class="field">
          <label for="url">Server-URL</label>
          <InputText
            id="url"
            v-model="form.baseUrl"
            placeholder="https://svws-server.example.de"
            :disabled="loading"
          />
        </div>
        <div class="field">
          <label for="schema">Schema</label>
          <div v-if="schemaOptions.length > 0" class="select-wrap">
            <select
              id="schema"
              class="p-inputtext p-component schema-select"
              :value="selectValue"
              :disabled="loading"
              @change="onSchemaSelect"
            >
              <option value="" disabled>Datenbank wählen …</option>
              <option v-for="name in schemaOptions" :key="name" :value="name">{{ name }}</option>
              <option :value="MANUAL">Andere (manuell eingeben) …</option>
            </select>
            <i class="pi pi-chevron-down select-arrow" aria-hidden="true" />
          </div>
          <InputText
            v-if="showManualInput"
            :id="schemaOptions.length > 0 ? 'schema-manuell' : 'schema'"
            v-model="form.schema"
            placeholder="gemeinsame Datenbank"
            aria-label="Schema (manuelle Eingabe)"
            autocomplete="off"
            :disabled="loading"
          />
        </div>
        <div class="field">
          <label for="user">Benutzername</label>
          <InputText
            id="user"
            v-model="form.username"
            :disabled="loading"
          />
        </div>
        <div class="field">
          <label for="pass">Passwort</label>
          <Password
            id="pass"
            v-model="form.password"
            :feedback="false"
            toggleMask
            :disabled="loading"
          />
        </div>

        <Message v-if="fehler" severity="error">{{ fehler }}</Message>

        <Button
          type="submit"
          label="Verbinden"
          :loading="loading"
          class="w-full"
        />
      </form>
    </div>
    <LegalFooter />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { version } from '../../package.json'
import { useRouter } from 'vue-router'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { useAuthStore } from '@/stores/auth'
import { fetchSchemaList } from '@/utils/schemaList'
import LegalFooter from '@/components/LegalFooter.vue'
import ThemeToggle from '@/components/ThemeToggle.vue'

const router = useRouter()
const auth = useAuthStore()

// Zuletzt erfolgreich verwendete Verbindung (nur URL und Schema, nie Zugangsdaten).
const STORAGE_KEY = 'svws-asd-split.verbindung'

function loadLastConnection(): { baseUrl: string, schema: string } {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (parsed && typeof parsed === 'object') {
      const { baseUrl, schema } = parsed as { baseUrl?: unknown, schema?: unknown }
      return {
        baseUrl: typeof baseUrl === 'string' ? baseUrl : '',
        schema: typeof schema === 'string' ? schema : '',
      }
    }
  } catch { /* Lesefehler ignorieren */ }
  return { baseUrl: '', schema: '' }
}

function saveLastConnection(baseUrl: string, schema: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ baseUrl, schema }))
  } catch { /* Schreibfehler ignorieren */ }
}

// Vorrang: .env (Dev), dann gespeicherter Wert
const last = loadLastConnection()
const form = ref({
  baseUrl: (import.meta.env.DEV ? import.meta.env.VITE_SVWS_URL : '') || last.baseUrl,
  schema: (import.meta.env.DEV ? import.meta.env.VITE_SVWS_SCHEMA : '') || last.schema,
  username: import.meta.env.DEV ? (import.meta.env.VITE_SVWS_USERNAME ?? '') : '',
  password: import.meta.env.DEV ? (import.meta.env.VITE_SVWS_PASSWORD ?? '') : '',
})

const loading = ref(false)
const fehler = ref('')

// Verfügbare Schemata des Servers (leer: nicht erreichbar bzw. keine Liste → nur Textfeld)
const MANUAL = '__manual__'
const schemaOptions = ref<string[]>([])
const manualMode = ref(false)
let schemaTimer: ReturnType<typeof setTimeout> | null = null
let schemaAbort: AbortController | null = null

const showManualInput = computed(() => schemaOptions.value.length === 0 || manualMode.value)
const selectValue = computed(() => {
  if (manualMode.value) return MANUAL
  return schemaOptions.value.includes(form.value.schema) ? form.value.schema : ''
})

function onSchemaSelect(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value === MANUAL) {
    manualMode.value = true
    form.value.schema = ''
  } else {
    manualMode.value = false
    form.value.schema = value
  }
}

function scheduleSchemaLoad() {
  if (schemaTimer) clearTimeout(schemaTimer)
  schemaAbort?.abort()
  schemaOptions.value = []
  manualMode.value = false
  if (!form.value.baseUrl.trim()) return
  schemaTimer = setTimeout(async () => {
    const controller = new AbortController()
    schemaAbort = controller
    // Selbstsignierte Zertifikate werden im Tool generell akzeptiert (Electron/Dev-Proxy)
    const names = await fetchSchemaList(form.value.baseUrl, true, controller.signal)
    if (controller.signal.aborted) return
    schemaOptions.value = names
    // Vorbelegter Wert nicht in der Liste: "Andere …" wählen, Wert im Textfeld behalten
    if (names.length > 0 && form.value.schema.trim() !== '' && !names.includes(form.value.schema)) {
      manualMode.value = true
    }
  }, 600)
}

watch(() => form.value.baseUrl, scheduleSchemaLoad, { immediate: true })
onBeforeUnmount(() => {
  if (schemaTimer) clearTimeout(schemaTimer)
  schemaAbort?.abort()
})

async function handleConnect() {
  fehler.value = ''
  loading.value = true
  try {
    await auth.connect(form.value)
    saveLastConnection(form.value.baseUrl, form.value.schema)
    router.push({ name: 'dashboard' })
  } catch {
    fehler.value = 'Verbindung fehlgeschlagen. Bitte URL, Schema und Zugangsdaten prüfen.'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.connect-wrapper {
  min-height: 100vh;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
}

.connect-theme {
  position: absolute;
  top: 1rem;
  right: 1rem;
}

.connect-card {
  background: var(--surface);
  border: 1px solid var(--app-border);
  border-radius: 12px;
  padding: 2.5rem;
  width: 100%;
  max-width: 420px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.08);
}

h1 {
  margin: 0 0 0.1rem;
  font-size: 1.75rem;
  color: var(--accent);
  text-align: center;
}

.version {
  margin: 0 0 0.5rem;
  font-size: 0.75rem;
  color: var(--app-ink);
  opacity: 0.5;
  text-align: center;
}

.subtitle {
  margin: 0 0 2rem;
  color: var(--app-ink);
  opacity: 0.7;
  text-align: center;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  margin-bottom: 1.25rem;
}

.field label {
  font-size: 0.875rem;
  font-weight: 500;
}

.select-wrap {
  position: relative;
}

.schema-select {
  width: 100%;
  appearance: none;
  padding-right: 2.25rem;
  cursor: pointer;
}

.select-arrow {
  position: absolute;
  right: 0.75rem;
  top: 50%;
  transform: translateY(-50%);
  font-size: 0.75rem;
  pointer-events: none;
  opacity: 0.7;
}

.field :deep(input),
.field :deep(.p-password) {
  width: 100%;
}
</style>
