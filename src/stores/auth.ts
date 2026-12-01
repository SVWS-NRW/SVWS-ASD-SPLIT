import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { createApiClient, destroyApiClient } from '@/services/apiClient'
import { loadSchulstammdaten } from '@/services/svwsService'
import { useSchuljahresabschnittStore } from './schuljahresabschnitt'
import { useZuordnungStore } from './zuordnung'
import { useEinstellungenStore } from './einstellungen'

export interface AuthConfig {
  baseUrl: string
  schema: string
  username: string
  password: string
}

/**
 * Verbindung zur gemeinsamen Datenbank (Quellschema), in der alle Schüler beider
 * Schulnummern geführt werden. Das Passwort liegt nur im Closure des API-Clients (ADR 0010).
 */
export const useAuthStore = defineStore('auth', () => {
  const baseUrl = ref('')
  const schema = ref('')
  const username = ref('')
  const schulNr = ref<number | null>(null)
  const schulform = ref('')
  const schulbezeichnung = ref('')
  const _connected = ref(false)

  const isConnected = computed(() => _connected.value)

  async function connect(config: AuthConfig): Promise<void> {
    createApiClient(config.baseUrl, config.schema, config.username, config.password)
    try {
      const stammdaten = await loadSchulstammdaten()
      useSchuljahresabschnittStore().setFromStammdaten(stammdaten)
      baseUrl.value = config.baseUrl
      schema.value = config.schema
      username.value = config.username
      schulNr.value = stammdaten.schulNr
      schulform.value = stammdaten.schulform
      schulbezeichnung.value = stammdaten.bezeichnung
      _connected.value = true
    } catch (e) {
      destroyApiClient()
      throw e
    }
  }

  function disconnect(): void {
    destroyApiClient()
    useSchuljahresabschnittStore().clear()
    useZuordnungStore().clear()
    useEinstellungenStore().clear()
    baseUrl.value = ''
    schema.value = ''
    username.value = ''
    schulNr.value = null
    schulform.value = ''
    schulbezeichnung.value = ''
    _connected.value = false
  }

  return {
    baseUrl, schema, username, schulNr, schulform, schulbezeichnung,
    isConnected, connect, disconnect,
  }
})
