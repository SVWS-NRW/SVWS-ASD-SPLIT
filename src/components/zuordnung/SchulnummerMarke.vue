<template>
  <span
    class="marke"
    :class="{ 'marke--offen': !stammschule }"
    :style="stammschule ? { '--marke-farbe': `var(--split-schule-${stammschule.farbe})` } : undefined"
    :title="titel"
  >
    <span class="marke-punkt" />
    <span class="marke-text">{{ text }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Stammschule } from '@/models/Zuordnung'

const props = defineProps<{
  /** null = keine/unbekannte Stammschule */
  stammschule: Stammschule | null
  /** Anzeige, wenn keine Stammschule bekannt ist (z. B. „offen“ oder eine fremde Schulnummer) */
  ersatz?: string
  /** nur die Schulnummer statt Kürzel anzeigen */
  nurNummer?: boolean
}>()

const text = computed(() => {
  const s = props.stammschule
  if (!s) return props.ersatz ?? 'offen'
  return props.nurNummer || !s.kuerzel ? s.schulnummer : s.kuerzel
})

const titel = computed(() => {
  const s = props.stammschule
  if (!s) return props.ersatz ?? 'keine eindeutige Stammschule'
  return [s.schulnummer, s.kuerzel, s.bezeichnung].filter(Boolean).join(' · ')
})
</script>

<style scoped>
.marke {
  --marke-farbe: var(--split-offen);
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.1rem 0.55rem 0.1rem 0.45rem;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--marke-farbe) 55%, transparent);
  background: color-mix(in srgb, var(--marke-farbe) 14%, transparent);
  font-size: 0.85rem;
  font-weight: 600;
  white-space: nowrap;
  line-height: 1.4;
}
.marke-punkt {
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 50%;
  background: var(--marke-farbe);
  flex-shrink: 0;
}
.marke--offen { font-style: italic; }
</style>
