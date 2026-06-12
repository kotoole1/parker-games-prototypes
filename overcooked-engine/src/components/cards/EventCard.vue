<script setup lang="ts">
import { computed } from 'vue'
import type { EventCard, CardSlot } from '../../engine/types'

const props = defineProps<{
  slot: CardSlot
}>()

const emit = defineEmits<{
  (e: 'acknowledge'): void
  (e: 'complete'): void
}>()

const card = computed(() => props.slot.card as EventCard)
const acked = computed(() => props.slot.acknowledged)
const remaining = computed(() => props.slot.countdownRemaining)
const total = computed(() => card.value.countdown)
const pct = computed(() => {
  if (remaining.value === undefined || !total.value) return null
  return Math.max(0, Math.min(100, (remaining.value / total.value) * 100))
})

const showText = computed(() => (acked.value ? card.value.text : card.value.text_before_acknowledge ?? card.value.text))

// Named palette for the `color:` YAML field. Anything not in here is passed
// through verbatim, so existing hex colors and custom values still work.
const PALETTE: Record<string, string> = {
  red: 'var(--evt-red)',
  orange: 'var(--evt-orange)',
  yellow: 'var(--evt-yellow)',
  green: 'var(--evt-green)',
  blue: 'var(--evt-blue)',
  purple: 'var(--evt-purple)',
  slate: 'var(--evt-slate)',
}
const cssColor = computed(() => {
  const c = card.value.color
  if (!c) return 'var(--evt-slate)'
  return PALETTE[c.toLowerCase()] ?? c
})
</script>

<template>
  <div class="card" :style="{ background: cssColor }">
    <div class="title">{{ card.title }}</div>
    <div v-if="showText" class="body" v-text="showText"></div>
    <div v-if="pct !== null" class="bar"><div class="fill" :style="{ width: pct + '%' }"></div></div>
    <div v-if="remaining !== undefined && acked" class="remaining">{{ Math.ceil(remaining) }}s</div>
    <div class="actions">
      <button v-if="!acked && card.acknowledge" class="primary" @click="emit('acknowledge')">Okay</button>
      <button v-if="acked && card.complete" class="primary" @click="emit('complete')">Complete</button>
    </div>
  </div>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  padding: 1.15rem;
  border-radius: var(--radius);
  min-width: 17rem;
  color: white;
  box-shadow: var(--shadow);
}
.title {
  font-weight: 700;
  font-size: 1.5rem;
}
.body {
  white-space: pre-line;
  line-height: 1.35;
  font-size: 1.05rem;
}
.bar {
  width: 100%;
  height: 6px;
  background: rgba(255, 255, 255, 0.25);
  border-radius: 3px;
  overflow: hidden;
}
.fill {
  height: 100%;
  background: rgba(255, 255, 255, 0.85);
  transition: width 0.1s linear;
}
.remaining {
  font-size: 0.95rem;
  opacity: 0.85;
  font-variant-numeric: tabular-nums;
}
.actions {
  display: flex;
  gap: 0.6rem;
  margin-top: auto;
}
.actions button {
  font-size: 1.05rem;
  padding: 0.55rem 1rem;
}
</style>
