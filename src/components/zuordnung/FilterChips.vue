<template>
  <div v-if="filter.length" class="filter-chips" aria-label="Aktive Filter">
    <span class="filter-label"><i class="pi pi-filter" /> Gefiltert:</span>
    <button
      v-for="f in filter"
      :key="f.schluessel"
      type="button"
      class="chip"
      :title="`Filter „${f.text}“ lösen`"
      @click="emit('loesen', f.schluessel)"
    >
      {{ f.text }} <i class="pi pi-times" />
    </button>
    <button v-if="filter.length > 1" type="button" class="alle-loesen" @click="emit('alleLoesen')">
      Alle Filter lösen
    </button>
  </div>
</template>

<script setup lang="ts">
export interface AktiverFilter {
  schluessel: string
  text: string
}

defineProps<{ filter: AktiverFilter[] }>()
const emit = defineEmits<{ loesen: [schluessel: string]; alleLoesen: [] }>()
</script>

<style scoped>
.filter-chips {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
}
.filter-label {
  font-size: 0.85rem;
  color: var(--p-text-muted-color);
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  border: 1px solid var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  color: var(--app-ink);
  font: inherit;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
}
.chip .pi { font-size: 0.7rem; color: var(--accent); }
.chip:hover { background: color-mix(in srgb, var(--accent) 22%, transparent); }
.alle-loesen {
  border: none;
  background: transparent;
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 2px;
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}
</style>
