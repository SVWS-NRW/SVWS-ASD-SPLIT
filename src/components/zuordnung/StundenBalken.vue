<template>
  <div class="balken-zeile" :title="titel">
    <div class="balken">
      <div
        v-for="seg in segmente"
        :key="seg.schluessel"
        class="segment"
        :style="{ flexGrow: seg.stunden, background: seg.farbe }"
      />
    </div>
    <span class="balken-zahl">{{ formatStunden(gesamt) }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { OHNE_ZUORDNUNG, type Stammschule } from '@/models/Zuordnung'
import { formatStunden } from '@/services/zuordnung'

const props = defineProps<{
  stunden: Record<string, number>
  stammschulen: Stammschule[]
}>()

const segmente = computed(() => {
  const liste = props.stammschulen
    .filter(s => (props.stunden[s.schulnummer] ?? 0) > 0)
    .map(s => ({ schluessel: s.schulnummer, stunden: props.stunden[s.schulnummer], farbe: `var(--split-schule-${s.farbe})`, name: s.kuerzel ?? s.schulnummer }))
  const offen = props.stunden[OHNE_ZUORDNUNG] ?? 0
  if (offen > 0) liste.push({ schluessel: OHNE_ZUORDNUNG, stunden: offen, farbe: 'var(--split-offen)', name: 'ohne eindeutige Stammschule' })
  return liste
})

const gesamt = computed(() => segmente.value.reduce((n, s) => n + s.stunden, 0))

const titel = computed(() => segmente.value.map(s => `${s.name}: ${formatStunden(s.stunden)} Std.`).join('\n'))
</script>

<style scoped>
.balken-zeile {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.balken {
  flex: 1;
  display: flex;
  height: 0.8rem;
  min-width: 5rem;
  border-radius: 999px;
  overflow: hidden;
  background: var(--app-border);
  gap: 2px;
}
.segment { min-width: 3px; }
.balken-zahl {
  width: 2.5rem;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
