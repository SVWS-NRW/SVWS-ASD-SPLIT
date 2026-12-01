<template>
  <div class="dashboard">
    <header class="dashboard-header">
      <h1>SVWS ASD-Split</h1>
      <div class="header-actions">
        <ThemeToggle />
        <Button
          label="Abmelden"
          icon="pi pi-sign-out"
          severity="secondary"
          text
          @click="handleLogout"
        />
      </div>
    </header>

    <div class="tile-grid">
      <!-- Gemeinsame Datenbank (Info-Kachel, nicht navigierbar) -->
      <div class="tile tile--info">
        <div class="tile-icon"><i class="pi pi-database" /></div>
        <div class="tile-body">
          <span class="tile-title">Gemeinsame Datenbank</span>
          <dl class="info-list">
            <dt>Schulnummer</dt>
            <dd>{{ auth.schulNr ?? '–' }}</dd>
            <dt>Schule</dt>
            <dd>{{ auth.schulbezeichnung || '–' }}</dd>
            <dt>Schulform</dt>
            <dd>{{ auth.schulform || '–' }}</dd>
            <dt>Schema</dt>
            <dd>{{ auth.schema }}</dd>
            <dt>Server</dt>
            <dd class="url">{{ auth.baseUrl }}</dd>
            <dt>Benutzer</dt>
            <dd>{{ auth.username }}</dd>
            <dt>Abschnitt</dt>
            <dd>{{ abschnittStore.aktuell?.bezeichnung ?? '–' }}</dd>
          </dl>
        </div>
      </div>

      <!-- Schritt 1: Zuordnung (ADR 0019) -->
      <div class="tile tile--nav tile--accent" @click="router.push({ name: 'zuordnung' })">
        <div class="tile-icon"><i class="pi pi-sitemap" /></div>
        <div class="tile-body">
          <span class="tile-title">Stammschul-Zuordnung</span>
          <span class="tile-sub">Schüler und Lehrkräfte den Schulnummern zuordnen und prüfen</span>
        </div>
        <i class="pi pi-chevron-right tile-arrow" />
      </div>

      <!-- Schritt 2: Statistik-Datenbanken (ADR 0020) -->
      <div class="tile tile--nav" @click="router.push({ name: 'statistikdb' })">
        <div class="tile-icon"><i class="pi pi-clone" /></div>
        <div class="tile-body">
          <span class="tile-title">Statistik-Datenbanken erzeugen</span>
          <span class="tile-sub">Je Schulnummer ein frisches Schema anlegen; Übertragung folgt</span>
        </div>
        <i class="pi pi-chevron-right tile-arrow" />
      </div>

      <!-- Einstellungen (ADR 0020) -->
      <div class="tile tile--nav" @click="router.push({ name: 'einstellungen' })">
        <div class="tile-icon"><i class="pi pi-cog" /></div>
        <div class="tile-body">
          <span class="tile-title">Einstellungen</span>
          <span class="tile-sub">Schulnummern für die Statistik</span>
        </div>
        <i class="pi pi-chevron-right tile-arrow" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import { useAuthStore } from '@/stores/auth'
import { useSchuljahresabschnittStore } from '@/stores/schuljahresabschnitt'
import ThemeToggle from '@/components/ThemeToggle.vue'

const router = useRouter()
const auth = useAuthStore()
const abschnittStore = useSchuljahresabschnittStore()

function handleLogout() {
  auth.disconnect()
  router.push({ name: 'connect' })
}
</script>

<style scoped>
.dashboard {
  min-height: 100vh;
  padding: 2rem;
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

.dashboard-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.dashboard-header h1 {
  margin: 0;
  font-size: 1.75rem;
}

.tile-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.5rem;
}

@media (max-width: 900px) {
  .tile-grid { grid-template-columns: repeat(2, 1fr); }
}

@media (max-width: 560px) {
  .tile-grid { grid-template-columns: 1fr; }
}

.tile {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  padding: 2rem 1.5rem;
  border-radius: 0.75rem;
  border: 1px solid var(--p-content-border-color);
  background: var(--p-content-background);
}

.tile--nav {
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, box-shadow 0.15s;
}

.tile--nav:hover {
  background: var(--p-highlight-background);
  border-color: var(--p-primary-color);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.tile--accent .tile-icon {
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}

.tile--gesperrt {
  cursor: not-allowed;
  opacity: 0.45;
}

.tile-badge {
  align-self: flex-start;
  margin-top: 0.35rem;
  font-size: 0.75rem;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  border: 1px solid var(--app-border);
  color: var(--p-text-muted-color);
}

.tile--info {
  align-items: flex-start;
}

.tile-icon {
  flex-shrink: 0;
  width: 4rem;
  height: 4rem;
  border-radius: 0.6rem;
  background: var(--p-primary-50, #eff6ff);
  color: var(--p-primary-color);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.6rem;
}

.tile-icon .pi {
  font-size: 1.6rem;
}

.tile-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}

.tile-title {
  font-weight: 600;
  font-size: 1.25rem;
}

.tile-sub {
  font-size: 0.95rem;
  color: var(--p-text-muted-color);
}

.tile-arrow {
  flex-shrink: 0;
  color: var(--p-text-muted-color);
  font-size: 1rem;
}

.info-list {
  margin: 0.35rem 0 0 0;
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 0.75rem;
  row-gap: 0.25rem;
  font-size: 0.95rem;
}

.info-list dt {
  color: var(--p-text-muted-color);
  font-weight: 500;
}

.info-list dd {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.info-list .url {
  font-size: 0.85rem;
}
</style>
