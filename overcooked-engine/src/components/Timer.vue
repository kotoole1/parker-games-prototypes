<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  remainingSec: number
  totalSec: number
  paused: boolean
}>()

const emit = defineEmits<{
  (e: 'pause'): void
  (e: 'resume'): void
  (e: 'giveUp'): void
  (e: 'addTime', sec: number): void
}>()

const display = computed(() => {
  const total = Math.max(0, Math.ceil(props.remainingSec))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
})

const pct = computed(() => {
  if (props.totalSec === 0) return 0
  return Math.max(0, Math.min(100, (props.remainingSec / props.totalSec) * 100))
})

function togglePause() {
  if (props.paused) emit('resume')
  else emit('pause')
}
</script>

<template>
  <div class="timer-block">
    <div class="time" :class="{ low: remainingSec < 30 }">{{ display }}</div>
    <div class="bar"><div class="fill" :style="{ width: pct + '%' }"></div></div>
    <div class="controls">
      <button class="subtle" @click="emit('addTime', -10)" title="Take 10 seconds off the clock">−10s</button>
      <button class="subtle" @click="togglePause" title="Space">{{ paused ? '▶ resume' : '⏸ pause' }}</button>
      <button class="subtle" @click="emit('addTime', 10)" title="Add 10 seconds to the clock">+10s</button>
      <button class="subtle danger" @click="emit('giveUp')">give up?</button>
    </div>
  </div>
</template>

<style scoped>
.timer-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
  padding: 0.55rem 0.85rem;
  background: linear-gradient(180deg, var(--bg-soft), var(--bg));
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}
.time {
  font-size: clamp(2.4rem, 5.5vh, 4.5rem);
  font-weight: 700;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}
.time.low {
  color: var(--warn);
}
.bar {
  width: 100%;
  height: 6px;
  background: rgba(255, 255, 255, 0.06);
  border-radius: 3px;
  overflow: hidden;
}
.fill {
  height: 100%;
  background: linear-gradient(90deg, var(--good), var(--accent));
  transition: width 0.1s linear;
}
.controls {
  display: flex;
  gap: 0.4rem;
  margin-top: 0.2rem;
  font-size: 0.8rem;
}
</style>
