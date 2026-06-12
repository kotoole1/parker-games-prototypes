<script setup lang="ts">
import { computed } from 'vue'
import type { Ruleset, GameStats } from '../engine/types'

const props = defineProps<{
  ruleset: Ruleset
  stats: GameStats
}>()

const rows = computed(() => {
  const baseRows = [
    { name: 'score', label: 'Score' },
    { name: 'succeeded', label: 'Done' },
    { name: 'failed', label: 'Failed' },
  ]
  const extras = (props.ruleset.stats ?? []).map((s) => ({ name: s.name, label: s.label ?? s.name }))
  return [...baseRows, ...extras]
})
</script>

<template>
  <div class="stats">
    <div v-for="row in rows" :key="row.name" class="row">
      <div class="label">{{ row.label }}</div>
      <div class="value" :class="{ negative: (stats[row.name] ?? 0) < 0 }">
        {{ stats[row.name] ?? 0 }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.stats {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.55rem 0.85rem;
  background: var(--bg-soft);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}
.row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.85rem;
}
.label {
  color: var(--fg-soft);
  text-transform: uppercase;
  font-size: 0.64rem;
  letter-spacing: 0.08em;
}
.value {
  font-variant-numeric: tabular-nums;
  font-size: 1.05rem;
  font-weight: 700;
}
.value.negative {
  color: var(--bad);
}
</style>
