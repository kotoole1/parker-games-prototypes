<script setup lang="ts">
import { computed } from 'vue'
import type { LogEntry } from '../engine/types'

const props = defineProps<{ entries: LogEntry[] }>()

const ordered = computed(() => props.entries.slice().reverse())

function classFor(e: LogEntry): string {
  switch (e.kind) {
    case 'complete':
      return 'good'
    case 'fail':
    case 'drop':
    case 'queue_full':
      return 'bad'
    case 'spawn':
    case 'acknowledge':
      return 'dim'
    case 'effect':
    case 'replace':
      return 'warn'
    case 'pause':
    case 'resume':
      return 'dim'
    case 'end':
    case 'give_up':
      return 'end'
    default:
      return ''
  }
}

function fmtTime(t: number): string {
  const m = Math.floor(t / 60)
  const s = (t % 60).toFixed(1).padStart(4, '0')
  return `${m}:${s}`
}
</script>

<template>
  <div class="log">
    <div v-for="(e, i) in ordered" :key="i" class="entry" :class="classFor(e)">
      <span class="t">{{ fmtTime(e.t) }}</span>
      <span class="k">{{ e.kind }}</span>
      <span v-if="e.queue" class="q">{{ e.queue }}</span>
      <span v-if="e.card" class="c">{{ e.card }}</span>
      <span v-if="e.points !== undefined" class="p">+{{ e.points }}</span>
      <span v-if="e.detail" class="d">{{ e.detail }}</span>
    </div>
  </div>
</template>

<style scoped>
.log {
  font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, monospace;
  font-size: 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  max-height: 24rem;
  overflow: auto;
  padding: 0.6rem 0.8rem;
  background: var(--bg-soft);
  border-radius: var(--radius);
}
.entry {
  display: flex;
  gap: 0.6rem;
  align-items: baseline;
}
.t { color: var(--fg-dim); width: 4.5rem; font-variant-numeric: tabular-nums; }
.k { font-weight: 600; min-width: 6.5rem; }
.q { color: var(--fg-soft); }
.c { font-weight: 500; }
.p { color: var(--good); }
.d { color: var(--fg-dim); font-style: italic; }
.good { color: var(--good); }
.good .k { color: var(--good); }
.bad { color: var(--bad); }
.bad .k { color: var(--bad); }
.warn .k { color: var(--warn); }
.dim { color: var(--fg-dim); }
.end .k { color: var(--accent); }
</style>
