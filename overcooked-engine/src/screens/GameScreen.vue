<script setup lang="ts">
import { onMounted, onBeforeUnmount, watch } from 'vue'
import type { GameSetup } from '../engine/useGame'
import { useGame } from '../engine/useGame'
import Timer from '../components/Timer.vue'
import Queue from '../components/Queue.vue'
import StatsPanel from '../components/StatsPanel.vue'
import RulesPanel from '../components/RulesPanel.vue'
import type { GameState } from '../engine/types'

const props = defineProps<{ setup: GameSetup }>()
const emit = defineEmits<{
  (e: 'ended', state: GameState): void
}>()

const game = useGame(props.setup)
game.start()

watch(
  () => game.state.status,
  (s) => {
    if (s === 'ended') emit('ended', game.state)
  },
)

// Spacebar toggles pause/resume. Ignored when focus is on a button/input.
function onKey(e: KeyboardEvent) {
  if (e.code !== 'Space') return
  const t = e.target as HTMLElement | null
  if (t && (t.tagName === 'BUTTON' || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
  if (game.state.status === 'ended') return
  e.preventDefault()
  if (game.state.status === 'paused') game.actions.resume()
  else game.actions.pause()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="screen">
    <header class="top">
      <Timer
        :remaining-sec="game.state.remainingSec"
        :total-sec="setup.ruleset.duration"
        :paused="game.state.status === 'paused'"
        @pause="game.actions.pause"
        @resume="game.actions.resume"
        @give-up="game.actions.giveUp"
        @add-time="game.actions.addTime"
      />
      <div class="rules-area">
        <div class="title">{{ setup.ruleset.title }}</div>
        <RulesPanel :rules="setup.ruleset.rules" />
      </div>
    </header>

    <main class="queues">
      <Queue
        v-for="queue in Object.values(game.state.queues)"
        :key="queue.id"
        :queue="queue"
        :button-triggers="game.buttonTriggers.value"
        @complete="game.actions.complete"
        @acknowledge="game.actions.acknowledge"
        @fire-button="game.actions.fireButton"
      />
    </main>

    <aside class="stats-float">
      <StatsPanel :ruleset="setup.ruleset" :stats="game.state.stats" />
    </aside>

    <div v-if="game.state.status === 'paused'" class="paused-veil">PAUSED</div>
  </div>
</template>

<style scoped>
.screen {
  display: grid;
  grid-template-rows: auto 1fr;
  height: 100vh;
  gap: 0.6rem;
  padding: 0.6rem;
  position: relative;
}
.top {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.75rem;
  align-items: stretch;
  min-height: 17vh;
}
.rules-area {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  min-width: 0;
}
.title {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--fg-dim);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.queues {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding: 1.25rem;
  padding-bottom: 6rem;       /* leave room for the floating stats */
  background: var(--bg-soft);
  border-radius: var(--radius);
  overflow: auto;
  box-shadow: var(--shadow);
}
.stats-float {
  position: absolute;
  right: 1.1rem;
  bottom: 1.1rem;
  z-index: 2;
  pointer-events: none;
}
.stats-float :deep(.stats) {
  pointer-events: auto;
  background: rgba(35, 39, 48, 0.92);
  backdrop-filter: blur(6px);
  border: 1px solid #3b4150;
}
.paused-veil {
  position: absolute;
  inset: 0;
  background: rgba(10, 12, 16, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 5rem;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: var(--accent);
  pointer-events: none;
}
</style>
