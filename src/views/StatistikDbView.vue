<template>
  <div class="page">
    <div class="toolbar">
      <Button icon="pi pi-arrow-left" text title="Zurück zum Dashboard" @click="router.push({ name: 'dashboard' })" />
      <span class="toolbar-title">Statistik-Datenbanken</span>
      <div class="toolbar-sep" />
      <Button icon="pi pi-refresh" text title="Neu laden" :loading="laedt" @click="laden(true)" />
      <ThemeToggle />
    </div>

    <div v-if="laedt && !geladen" class="status-hint"><i class="pi pi-spin pi-spinner" /> Lade Schulnummern und Datenbanken…</div>

    <template v-else-if="geladen">
      <Message v-if="!einstellungen.schulnummern?.length" severity="warn" :closable="false">
        Es sind noch keine Schulnummern für die Statistik eingestellt.
        <Button label="Zu den Einstellungen" link class="inline-link" @click="router.push({ name: 'einstellungen' })" />
      </Message>

      <p v-else class="einleitung">
        Für jede Schulnummer wird auf diesem SVWS-Server ein eigenes Schema mit dem Namen der Schulnummer angelegt und
        mit der Schulnummer initialisiert (ADR 0017). Die gemeinsame Datenbank <strong>{{ auth.schema }}</strong> bleibt
        unverändert.
      </p>

      <div class="karten">
        <article
          v-for="z in ziele"
          :key="z.schulnummer"
          class="karte"
          :style="{ '--karte-farbe': `var(--split-schule-${farbe(z.schulnummer)})` }"
        >
          <header class="karte-kopf">
            <SchulnummerMarke :stammschule="einstellungen.stammschulen.find(s => s.schulnummer === z.schulnummer) ?? null" :ersatz="z.schulnummer" />
            <span class="karte-nummer">{{ z.schulnummer }}</span>
          </header>
          <span class="karte-bez">{{ einstellungen.katalogEintrag(z.schulnummer)?.kurzbezeichnung ?? 'nicht im Katalog Schulen' }}</span>
          <dl class="karte-daten">
            <dt>Zielschema</dt>
            <dd><code>{{ z.schema }}</code></dd>
            <dt>Status</dt>
            <dd>
              <span v-if="z.sperre" class="status status--fehler"><i class="pi pi-ban" /> gesperrt</span>
              <span v-else-if="z.vorhanden" class="status status--ok"><i class="pi pi-database" /> angelegt</span>
              <span v-else class="status"><i class="pi pi-circle" /> noch nicht angelegt</span>
            </dd>
          </dl>
          <Message v-if="z.sperre" severity="error" :closable="false" size="small">{{ z.sperre }}</Message>
          <Message v-else-if="z.vorhanden && !ergebnis[z.schulnummer]" severity="secondary" :closable="false" size="small">
            Die Statistik-Datenbank ist auf dem Server vorhanden. Beim Neuanlegen wird sie gelöscht; vorher lässt sie sich sichern.
          </Message>
          <div v-if="ergebnis[z.schulnummer]" class="ergebnis">
            <i class="pi pi-check-circle" />
            <span>
              Angelegt und eingerichtet. Anmeldung im SVWS-Client: Schema <code>{{ z.schema }}</code>, Benutzer
              <code>{{ ADMIN_BENUTZER }}</code> mit dem neuen Admin-Kennwort. Datenbank-Benutzer:
              <code>{{ ergebnis[z.schulnummer] }}</code>.
              ASD-Split speichert keine Kennwörter.
            </span>
          </div>
          <footer class="karte-fuss">
            <Button
              v-if="z.vorhanden && !z.sperre"
              label="Daten übertragen…"
              icon="pi pi-upload"
              @click="uebertragungZiel = z.schulnummer"
            />
            <Button
              :label="z.vorhanden ? 'Neu anlegen…' : 'Anlegen…'"
              :icon="z.vorhanden ? 'pi pi-replay' : 'pi pi-plus'"
              :severity="z.vorhanden ? 'secondary' : undefined"
              :disabled="!!z.sperre"
              @click="oeffneDialog(z)"
            />
          </footer>
        </article>
      </div>
    </template>

    <UebertragungDialog :schulnummer="uebertragungZiel" @schliessen="uebertragungZiel = null" />

    <!-- Dialog: Zugangsdaten abfragen und anlegen -->
    <Dialog
      v-model:visible="dialogOffen"
      modal
      :header="`Statistik-Datenbank ${aktuell?.schema ?? ''} ${ersetzen ? 'neu ' : ''}anlegen`"
      :style="{ width: '40rem' }"
      :closable="!laeuft && !sichert"
      @hide="vergissZugaenge"
    >
      <form class="formular" autocomplete="off" @submit.prevent="anlegen">
        <fieldset class="gruppe" :disabled="laeuft || fertig">
          <legend>MariaDB-Root</legend>
          <p class="gruppe-text">Nur zum Sichern, Löschen und Anlegen des Schemas. Das Kennwort wird nicht gespeichert und nach dem Vorgang verworfen.</p>
          <div class="feld">
            <label for="root-benutzer">Benutzer</label>
            <InputText id="root-benutzer" v-model="root.benutzer" autocomplete="off" />
          </div>
          <div class="feld">
            <label for="root-kennwort">Kennwort</label>
            <Password id="root-kennwort" v-model="root.kennwort" :feedback="false" toggle-mask input-class="w-full" autocomplete="new-password" />
          </div>
        </fieldset>

        <fieldset v-if="ersetzen" class="gruppe" :disabled="laeuft || sichert || fertig">
          <legend>Vorhandene Datenbank</legend>
          <p class="gruppe-text">
            Das Schema {{ aktuell?.schema }} wird gelöscht, alle Daten darin gehen verloren. Vorher lässt es sich als
            SQLite-Datei sichern (mit dem Root-Zugang von oben).
          </p>
          <div class="sicherung">
            <Button
              type="button"
              label="Sicherung herunterladen"
              icon="pi pi-download"
              severity="secondary"
              :loading="sichert"
              :disabled="!root.benutzer.trim() || !root.kennwort || fertig"
              @click="sichern"
            />
            <span v-if="sicherung" class="gruppe-text">Heruntergeladen: <code>{{ sicherung }}</code></span>
          </div>
          <label class="bestaetigung">
            <Checkbox v-model="bestaetigt" binary :disabled="laeuft || fertig" />
            <span>Die Sicherung ist gespeichert oder wird nicht gebraucht. Schema {{ aktuell?.schema }} löschen.</span>
          </label>
        </fieldset>

        <fieldset class="gruppe" :disabled="laeuft || fertig">
          <legend>Datenbank-Benutzer der Statistik-Datenbank</legend>
          <p class="gruppe-text">
            MariaDB-Benutzer des neuen Schemas (z. B. für den AdminClient und Sicherungen). Existiert der Benutzer
            schon, etwa von der anderen Statistik-Datenbank, bitte sein bisheriges Kennwort eingeben. Er wird vor dem
            Anlegen geprüft. ASD-Split speichert nichts davon.
          </p>
          <div class="feld">
            <label for="ziel-benutzer">Benutzer</label>
            <InputText id="ziel-benutzer" v-model="ziel.benutzer" autocomplete="off" />
          </div>
          <div class="feld">
            <label for="ziel-kennwort">Kennwort (mind. 8 Zeichen)</label>
            <Password id="ziel-kennwort" v-model="ziel.kennwort" :feedback="false" toggle-mask autocomplete="new-password" />
          </div>
          <div class="feld">
            <label for="ziel-wiederholung">Kennwort wiederholen</label>
            <Password id="ziel-wiederholung" v-model="wiederholung" :feedback="false" toggle-mask autocomplete="new-password" />
          </div>
        </fieldset>

        <fieldset class="gruppe" :disabled="laeuft || fertig">
          <legend>SVWS-Benutzer {{ ADMIN_BENUTZER }} der Statistik-Datenbank</legend>
          <p class="gruppe-text">
            Die Initialisierung legt den Benutzer {{ ADMIN_BENUTZER }} ohne Kennwort an. ASD-Split setzt danach dieses
            Kennwort. Bitte sicher notieren, es wird nicht gespeichert.
          </p>
          <div class="feld">
            <label for="admin-kennwort">Neues Admin-Kennwort</label>
            <Password id="admin-kennwort" v-model="admin.kennwort" :feedback="false" toggle-mask autocomplete="new-password" />
          </div>
          <div class="feld">
            <label for="admin-wiederholung">Kennwort wiederholen</label>
            <Password id="admin-wiederholung" v-model="admin.wiederholung" :feedback="false" toggle-mask autocomplete="new-password" />
          </div>
        </fieldset>

        <Message v-if="angezeigteFehler.length" severity="warn" :closable="false">
          <ul class="fehlerliste"><li v-for="f in angezeigteFehler" :key="f">{{ f }}</li></ul>
        </Message>

        <ol v-if="schritte.some(s => s.status !== 'offen')" class="schritte">
          <li v-for="s in schritte" :key="s.titel" :class="`schritt--${s.status}`">
            <i :class="symbol(s.status)" />
            <span class="schritt-titel">{{ s.titel }}</span>
            <span v-if="s.meldung" class="schritt-meldung">{{ s.meldung }}</span>
          </li>
        </ol>

        <Message v-if="abbruch" severity="error" :closable="false">{{ abbruch }}</Message>

        <div class="dialog-aktionen">
          <Button v-if="!fertig" type="button" label="Abbrechen" text :disabled="laeuft || sichert" @click="dialogOffen = false" />
          <Button
            v-if="!fertig"
            type="submit"
            :label="ersetzen ? 'Löschen und neu anlegen' : 'Anlegen'"
            icon="pi pi-database"
            :severity="ersetzen ? 'danger' : undefined"
            :loading="laeuft"
            :disabled="sichert || (ersetzen && !bestaetigt)"
          />
          <Button v-else type="button" label="Schließen" @click="dialogOffen = false" />
        </div>
      </form>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'
import Message from 'primevue/message'
import ThemeToggle from '@/components/ThemeToggle.vue'
import UebertragungDialog from '@/components/statistik/UebertragungDialog.vue'
import SchulnummerMarke from '@/components/zuordnung/SchulnummerMarke.vue'
import { useAuthStore } from '@/stores/auth'
import { useEinstellungenStore } from '@/stores/einstellungen'
import {
  ADMIN_BENUTZER, anlegeSchritte, ladeSchemaNamen, legeStatistikDatenbankAn, pruefeEingaben, sichereStatistikDatenbank,
  zielStatus,
  type Schritt, type SchrittStatus, type ZielStatus,
} from '@/services/statistikDb'
import { useErrorService } from '@/services/errorService'

const router = useRouter()
const auth = useAuthStore()
const einstellungen = useEinstellungenStore()
const { reportError } = useErrorService()

const schemata = ref<string[]>([])
const laedt = ref(false)
const geladen = ref(false)
/** Schulnummer → Name des angelegten Datenbank-Benutzers (nur Anzeige, ohne Kennwort) */
const ergebnis = reactive<Record<string, string>>({})

const ziele = computed(() => zielStatus(einstellungen.schulnummern ?? [], schemata.value, auth.schema))
const farbe = (sn: string) => einstellungen.stammschulen.find(s => s.schulnummer === sn)?.farbe ?? 1

async function laden(neu = false) {
  laedt.value = true
  try {
    await einstellungen.laden(neu)
    schemata.value = await ladeSchemaNamen()
    geladen.value = true
  } catch (e) {
    reportError(e, 'statistikdb/laden')
  } finally {
    laedt.value = false
  }
}

const uebertragungZiel = ref<string | null>(null)

// ── Dialog ───────────────────────────────────────────────────────────────────

const dialogOffen = ref(false)
const aktuell = ref<ZielStatus | null>(null)
const root = reactive({ benutzer: 'root', kennwort: '' })
const ziel = reactive({ benutzer: '', kennwort: '' })
const wiederholung = ref('')
const admin = reactive({ kennwort: '', wiederholung: '' })
const versucht = ref(false)
const laeuft = ref(false)
const fertig = ref(false)
/** Meldung, wenn ein Lauf nach dem Löschen oder Anlegen gescheitert ist */
const abbruch = ref('')
/** Vorhandenes Schema wird gelöscht und neu angelegt (beim Öffnen des Dialogs festgelegt) */
const ersetzen = ref(false)
const bestaetigt = ref(false)
const sichert = ref(false)
/** Dateiname der heruntergeladenen Sicherung */
const sicherung = ref('')
const schritte = ref<Schritt[]>([])

const eingaben = () => ({
  root: { ...root },
  dbBenutzer: { ...ziel },
  dbWiederholung: wiederholung.value,
  adminKennwort: admin.kennwort,
  adminWiederholung: admin.wiederholung,
})
const angezeigteFehler = computed(() => (versucht.value ? pruefeEingaben(eingaben()) : []))

function oeffneDialog(z: ZielStatus) {
  aktuell.value = z
  root.benutzer = 'root'
  ziel.benutzer = `svws_${z.schulnummer}`
  versucht.value = false
  fertig.value = false
  abbruch.value = ''
  ersetzen.value = z.vorhanden
  bestaetigt.value = false
  sicherung.value = ''
  delete ergebnis[z.schulnummer]
  schritte.value = anlegeSchritte(ersetzen.value).map(s => ({ titel: s.titel, status: 'offen' }))
  dialogOffen.value = true
}

/** Kennwörter verwerfen – beim Schließen und sobald ein Lauf etwas verändert hat (ADR 0020) */
function vergissZugaenge() {
  root.kennwort = ''
  ziel.kennwort = ''
  wiederholung.value = ''
  admin.kennwort = ''
  admin.wiederholung = ''
}

async function sichern() {
  if (!aktuell.value) return
  sichert.value = true
  try {
    const { name, inhalt } = await sichereStatistikDatenbank(auth.baseUrl, aktuell.value, { ...root })
    const url = URL.createObjectURL(inhalt)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    sicherung.value = name
  } catch (e) {
    reportError(e, 'statistikdb/sichern')
  } finally {
    sichert.value = false
  }
}

async function anlegen() {
  versucht.value = true
  if (!aktuell.value || angezeigteFehler.value.length > 0 || (ersetzen.value && !bestaetigt.value)) return
  const z = aktuell.value
  const plan = anlegeSchritte(ersetzen.value)
  const erledigt = (art: string) => schritte.value[plan.findIndex(s => s.art === art)]?.status === 'ok'
  laeuft.value = true
  abbruch.value = ''
  schritte.value = plan.map(s => ({ titel: s.titel, status: 'offen' }))
  try {
    const ok = await legeStatistikDatenbankAn(auth.baseUrl, z, eingaben(), (i, status, meldung) => {
      schritte.value[i] = { ...schritte.value[i], status, meldung }
    }, { ersetzen: ersetzen.value })
    if (ok) {
      ergebnis[z.schulnummer] = ziel.benutzer.trim()
      fertig.value = true
    } else if (erledigt('anlegen')) {
      abbruch.value = `Das Schema ${z.schema} wurde angelegt, die Einrichtung aber nicht abgeschlossen. Bitte den Dialog schließen und „Neu anlegen“ wählen.`
      fertig.value = true
    } else if (erledigt('loeschen')) {
      abbruch.value = `Das Schema ${z.schema} wurde gelöscht, aber nicht neu angelegt. Bitte den Dialog schließen und „Anlegen“ wählen.`
      fertig.value = true
    }
    // Sobald gelöscht oder angelegt wurde, Liste aktualisieren
    if (fertig.value) schemata.value = await ladeSchemaNamen()
  } catch (e) {
    reportError(e, 'statistikdb/anlegen')
  } finally {
    laeuft.value = false
    // Ist nichts verändert worden (z. B. falsches Kennwort), bleiben die Eingaben zum Korrigieren stehen
    if (fertig.value) vergissZugaenge()
    else versucht.value = false
  }
}

function symbol(s: SchrittStatus) {
  return { offen: 'pi pi-circle', laeuft: 'pi pi-spin pi-spinner', ok: 'pi pi-check-circle', fehler: 'pi pi-times-circle' }[s]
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
.einleitung { margin: 0; color: var(--p-text-muted-color); max-width: 70rem; }
.inline-link { padding: 0 0.25rem; }

.karten { display: grid; grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr)); gap: 1rem; }
.karte {
  --karte-farbe: var(--split-offen);
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 1.1rem 1.25rem;
  border-radius: 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-left: 0.4rem solid var(--karte-farbe);
  background: var(--p-content-background);
}
.karte-kopf { display: flex; align-items: center; gap: 0.5rem; font-weight: 600; }
.karte-nummer { color: var(--p-text-muted-color); font-variant-numeric: tabular-nums; }
.karte-bez { color: var(--p-text-muted-color); font-size: 0.9rem; }
.karte-daten { display: grid; grid-template-columns: auto 1fr; gap: 0.3rem 0.75rem; margin: 0; }
.karte-daten dt { color: var(--p-text-muted-color); }
.karte-daten dd { margin: 0; }
.karte-fuss { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 0.5rem; }
.status { display: inline-flex; align-items: center; gap: 0.35rem; font-weight: 600; color: var(--p-text-muted-color); }
.status--ok { color: var(--accent); }
.status--fehler { color: #dc2626; }
.ergebnis { display: flex; gap: 0.5rem; align-items: flex-start; color: var(--accent); font-size: 0.9rem; }
.ergebnis span { color: var(--app-ink); }

.formular { display: flex; flex-direction: column; gap: 1rem; }
.gruppe { border: 1px solid var(--p-content-border-color); border-radius: 0.5rem; padding: 0.75rem 1rem 1rem; margin: 0; display: flex; flex-direction: column; gap: 0.6rem; }
.gruppe legend { font-weight: 600; padding: 0 0.3rem; }
.gruppe-text { margin: 0; font-size: 0.85rem; color: var(--p-text-muted-color); }
.feld { display: grid; grid-template-columns: 12rem 1fr; align-items: center; gap: 0.75rem; }
.feld label { font-size: 0.9rem; }
.feld :deep(input), .feld :deep(.p-password) { width: 100%; }
.sicherung { display: flex; align-items: center; flex-wrap: wrap; gap: 0.75rem; }
.bestaetigung { display: flex; align-items: flex-start; gap: 0.5rem; font-size: 0.9rem; }
.fehlerliste { margin: 0; padding-left: 1.1rem; }
.schritte { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.4rem; }
.schritte li { display: grid; grid-template-columns: 1.5rem auto; gap: 0 0.4rem; align-items: start; }
.schritt-titel { font-weight: 600; }
.schritt-meldung { grid-column: 2; font-size: 0.85rem; color: var(--p-text-muted-color); }
.schritt--ok .pi { color: var(--accent); }
.schritt--fehler .pi, .schritt--fehler .schritt-meldung { color: #dc2626; }
.schritt--offen { color: var(--p-text-muted-color); }
.dialog-aktionen { display: flex; justify-content: flex-end; gap: 0.5rem; }
</style>
