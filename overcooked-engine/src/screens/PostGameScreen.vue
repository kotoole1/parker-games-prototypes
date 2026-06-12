<script setup lang="ts">
import { ref, watchEffect } from 'vue'
import type { GameState } from '../engine/types'
import type { PickedRuleset } from '../io/pickRules'
import { pickRulesFile } from '../io/pickRules'
import EventLog from '../components/EventLog.vue'

const props = defineProps<{
  previousState: GameState | null
  previousPicked: PickedRuleset | null
}>()

const emit = defineEmits<{
  (e: 'start', payload: { picked: PickedRuleset; notes: string }): void
}>()

const picked = ref<PickedRuleset | null>(null)
const notes = ref('')
const logOpen = ref(false)
const status = ref<string | null>(null)

// Pre-populate the picker with the last round's rules — Start will re-read
// from the file handle, so editing the YAML between rounds takes effect.
watchEffect(() => {
  if (!picked.value && props.previousPicked) picked.value = props.previousPicked
})

async function onPick() {
  status.value = null
  const result = await pickRulesFile()
  if (result) picked.value = result
}

function onStart() {
  if (!picked.value) {
    status.value = 'Pick a rules file first.'
    return
  }
  emit('start', { picked: picked.value, notes: notes.value })
}
</script>

<template>
  <div class="screen">
    <div class="left">
      <h1>Parker Games — playtest</h1>
      <section v-if="previousState" class="summary">
        <h2>Last run</h2>
        <div class="kv-grid">
          <div class="k">End</div><div class="v">{{ previousState.endReason ?? '—' }}</div>
          <div class="k">Score</div><div class="v">{{ previousState.stats.score }}</div>
          <div class="k">Completed</div><div class="v">{{ previousState.stats.succeeded }}</div>
          <div class="k">Failed</div><div class="v">{{ previousState.stats.failed }}</div>
          <template v-for="def in previousState.ruleset.stats ?? []" :key="def.name">
            <div class="k">{{ def.label ?? def.name }}</div>
            <div class="v">{{ previousState.stats[def.name] ?? 0 }}</div>
          </template>
        </div>
        <button class="subtle" @click="logOpen = !logOpen">{{ logOpen ? 'Hide' : 'Show' }} event log</button>
        <EventLog v-if="logOpen" :entries="previousState.log" />
      </section>
      <section v-else class="empty-summary">
        <p>No previous run.</p>
      </section>
    </div>

    <div class="right">
      <section class="notes">
        <h2>Notes</h2>
        <textarea v-model="notes" placeholder="What worked? What didn't? What to tweak?"></textarea>
      </section>
      <section class="select-rules">
        <button @click="onPick">Select rules…</button>
        <div v-if="picked" class="picked">
          <strong>{{ picked.ruleset.title }}</strong>
          <span class="filename">{{ picked.filename }}</span>
        </div>
      </section>
      <button class="primary start" :disabled="!picked" @click="onStart">Start</button>
      <div v-if="status" class="status">{{ status }}</div>
    </div>
  </div>
</template>

<style scoped>
.screen {
  display: grid;
  grid-template-columns: 3fr 2fr;
  gap: 1.5rem;
  height: 100vh;
  padding: 1.5rem;
  overflow: hidden;
}
.left,
.right {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-height: 0;
}
.left {
  overflow: auto;
}
h1 { font-size: 1.6rem; margin: 0; }
h2 { font-size: 1.1rem; margin: 0 0 0.5rem; color: var(--fg-soft); text-transform: uppercase; letter-spacing: 0.1em; }
.summary, .empty-summary, .notes, .select-rules {
  background: var(--bg-soft);
  border-radius: var(--radius);
  padding: 1rem 1.25rem;
}
.kv-grid {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.4rem 1.5rem;
  align-items: baseline;
  margin-bottom: 0.75rem;
}
.k { color: var(--fg-soft); text-transform: uppercase; font-size: 0.8rem; letter-spacing: 0.06em; }
.v { font-variant-numeric: tabular-nums; font-weight: 600; font-size: 1.2rem; }
.select-rules { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; }
.picked { display: flex; flex-direction: column; }
.filename { color: var(--fg-dim); font-size: 0.85rem; }
.start { font-size: 1.4rem; padding: 1rem 2rem; }
.status { color: var(--fg-soft); font-size: 0.9rem; }
</style>
