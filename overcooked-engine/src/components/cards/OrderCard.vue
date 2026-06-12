<script setup lang="ts">
import { computed } from 'vue'
import type { OrderCard, CardSlot } from '../../engine/types'
import IconGlyph from '../IconGlyph.vue'

const props = defineProps<{
  slot: CardSlot
}>()

const emit = defineEmits<{
  (e: 'complete'): void
}>()

const card = computed(() => props.slot.card as OrderCard)
const remaining = computed(() => props.slot.countdownRemaining)
const total = computed(() => card.value.countdown)
const pct = computed(() => {
  if (remaining.value === undefined || !total.value) return null
  return Math.max(0, Math.min(100, (remaining.value / total.value) * 100))
})
const urgent = computed(() => remaining.value !== undefined && remaining.value < 10)
</script>

<template>
  <div class="card" :class="{ urgent }">
    <div class="title">{{ card.title }}</div>
    <div v-if="card.ingredients" class="ingredients">
      <IconGlyph v-for="ing in card.ingredients" :key="ing" :name="ing" />
    </div>
    <div v-if="pct !== null" class="bar"><div class="fill" :style="{ width: pct + '%' }"></div></div>
    <div v-if="remaining !== undefined" class="remaining">{{ Math.ceil(remaining) }}s</div>
    <button class="primary complete" @click="emit('complete')">Complete</button>
    <div class="points">+{{ card.points ?? 1 }}</div>
  </div>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1.15rem 1.15rem 1.25rem;
  background: linear-gradient(180deg, var(--bg-card), var(--bg-soft));
  border-radius: var(--radius);
  border: 1px solid #3b4150;
  min-width: 17rem;
  position: relative;
  box-shadow: var(--shadow);
}
.card.urgent {
  border-color: var(--warn);
  box-shadow: 0 0 0 1px var(--warn), var(--shadow);
}
.title {
  font-weight: 600;
  font-size: 1.45rem;
}
.ingredients {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  align-items: center;
}
.ingredients :deep(.icon) {
  width: 2.4rem;
  height: 2.4rem;
}
.bar {
  width: 100%;
  height: 6px;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 3px;
  overflow: hidden;
}
.fill {
  height: 100%;
  background: var(--good);
  transition: width 0.1s linear;
}
.urgent .fill {
  background: var(--warn);
}
.remaining {
  font-size: 0.95rem;
  color: var(--fg-soft);
  font-variant-numeric: tabular-nums;
}
.complete {
  margin-top: auto;
  font-size: 1.05rem;
  padding: 0.55rem 1rem;
}
.points {
  position: absolute;
  top: 0.65rem;
  right: 0.85rem;
  font-size: 0.95rem;
  color: var(--fg-dim);
}
</style>
