import { reactive, computed, ref, onScopeDispose } from 'vue'
import type {
  GameState,
  Ruleset,
  Deck,
  GameStats,
  QueueState,
  CardSlot,
} from './types'
import { applyEffect, log, makeSlot } from './effects'
import {
  initTriggerRuntimes,
  tickIntervalTriggers,
  fireButtonTrigger,
  resolveStartCards,
  type TriggerRuntime,
} from './triggers'

export interface GameSetup {
  ruleset: Ruleset
  rulesetRawText: string
  rulesetFilename: string
  decks: Record<string, Deck>
}

const TICK_MS = 100
const TICK_SEC = TICK_MS / 1000

function makeInitialStats(ruleset: Ruleset): GameStats {
  const stats: GameStats = { score: 0, succeeded: 0, failed: 0 }
  for (const def of ruleset.stats ?? []) {
    stats[def.name] = def.initial ?? 0
  }
  return stats
}

function makeInitialQueues(
  ruleset: Ruleset,
  decks: Record<string, Deck>,
): Record<string, QueueState> {
  const queues: Record<string, QueueState> = {}
  for (const def of ruleset.queues) {
    const slots: (CardSlot | null)[] = new Array(def.size).fill(null)
    if (def.start_with) {
      const cards = resolveStartCards(def.start_with, decks)
      for (let i = 0; i < Math.min(cards.length, def.size); i++) {
        slots[i] = makeSlot(cards[i])
      }
    }
    queues[def.id] = { id: def.id, size: def.size, slots }
  }
  return queues
}

export function createInitialState(setup: GameSetup): GameState {
  const state: GameState = {
    ruleset: setup.ruleset,
    rulesetRawText: setup.rulesetRawText,
    rulesetFilename: setup.rulesetFilename,
    status: 'running',
    elapsedSec: 0,
    remainingSec: setup.ruleset.duration,
    queues: makeInitialQueues(setup.ruleset, setup.decks),
    stats: makeInitialStats(setup.ruleset),
    log: [],
  }
  // Pre-fill spawns get a "spawn" log entry like trigger-fired ones do, so the
  // playtest log makes sense without special-casing t=0.
  for (const queue of Object.values(state.queues)) {
    for (const slot of queue.slots) {
      if (!slot) continue
      log(state, { kind: 'spawn', queue: queue.id, card: slot.card.id ?? slot.card.title, detail: 'start_with' })
    }
  }
  return state
}

// Drive the game forward by one tick. Exported so tests can call it directly
// without relying on real timers.
export function tick(
  state: GameState,
  runtimes: TriggerRuntime[],
  decks: Record<string, Deck>,
  dtSec: number = TICK_SEC,
): void {
  if (state.status !== 'running') return

  state.elapsedSec += dtSec
  state.remainingSec = Math.max(0, state.ruleset.duration - state.elapsedSec)

  // Per-card countdowns.
  for (const queue of Object.values(state.queues)) {
    for (let i = 0; i < queue.slots.length; i++) {
      const slot = queue.slots[i]
      if (!slot || slot.countdownRemaining === undefined) continue
      if (!slot.acknowledged) continue
      slot.countdownRemaining -= dtSec
      if (slot.countdownRemaining <= 0) {
        handleCountdownExpiry(state, queue, i)
      }
    }
  }

  // Interval triggers fire after the time advance.
  tickIntervalTriggers(state, runtimes, decks)

  // End conditions: time-out trumps everything if state still running.
  if (state.status === 'running' && state.remainingSec <= 0) {
    endGame(state, 'time')
  }
}

function handleCountdownExpiry(state: GameState, queue: QueueState, slotIdx: number): void {
  const slot = queue.slots[slotIdx]
  if (!slot) return
  const cardLabel = slot.card.id ?? slot.card.title
  if (slot.card.type === 'order') {
    state.stats.failed += 1
    const replacement = applyEffect(state, slot.card.on_fail, { queue: queue.id, card: cardLabel })
    queue.slots[slotIdx] = replacement ?? null
    log(state, { kind: 'fail', queue: queue.id, card: cardLabel, detail: 'countdown expired' })
  } else {
    // Event card timer ran out → apply on_timer (may replace_with).
    const replacement = applyEffect(state, slot.card.on_timer, { queue: queue.id, card: cardLabel })
    queue.slots[slotIdx] = replacement ?? null
    log(state, { kind: 'fail', queue: queue.id, card: cardLabel, detail: 'event timer expired' })
  }
}

export function completeSlot(state: GameState, queueId: string, slotId: number): void {
  if (state.status !== 'running') return
  const queue = state.queues[queueId]
  if (!queue) return
  const idx = queue.slots.findIndex((s) => s?.slotId === slotId)
  if (idx === -1) return
  const slot = queue.slots[idx]!
  const cardLabel = slot.card.id ?? slot.card.title

  if (slot.card.type === 'order') {
    const points = slot.card.points ?? 1
    state.stats.succeeded += 1
    state.stats.score += points
    const replacement = applyEffect(state, slot.card.on_complete, { queue: queue.id, card: cardLabel })
    queue.slots[idx] = replacement ?? null
    log(state, { kind: 'complete', queue: queue.id, card: cardLabel, points })
  } else {
    // Event card complete; on_complete may replace_with.
    const replacement = applyEffect(state, slot.card.on_complete, { queue: queue.id, card: cardLabel })
    queue.slots[idx] = replacement ?? null
    log(state, { kind: 'complete', queue: queue.id, card: cardLabel })
  }
}

export function acknowledgeSlot(state: GameState, queueId: string, slotId: number): void {
  if (state.status !== 'running') return
  const queue = state.queues[queueId]
  if (!queue) return
  const slot = queue.slots.find((s) => s?.slotId === slotId)
  if (!slot || slot.card.type !== 'event' || slot.acknowledged) return
  slot.acknowledged = true
  if (slot.card.countdown !== undefined) {
    slot.countdownRemaining = slot.card.countdown
  }
  log(state, { kind: 'acknowledge', queue: queue.id, card: slot.card.id ?? slot.card.title })
}

export function pauseGame(state: GameState): void {
  if (state.status !== 'running') return
  state.status = 'paused'
  log(state, { kind: 'pause' })
}

export function resumeGame(state: GameState): void {
  if (state.status !== 'paused') return
  state.status = 'running'
  log(state, { kind: 'resume' })
}

export function giveUp(state: GameState): void {
  if (state.status === 'ended') return
  endGame(state, 'aborted')
}

// Shift the round clock. Positive `deltaRemainingSec` adds time; negative
// removes it. Elapsed is clamped to [0, duration] so the timer stays sane.
export function adjustTime(state: GameState, deltaRemainingSec: number): void {
  if (state.status === 'ended') return
  state.elapsedSec = Math.max(
    0,
    Math.min(state.ruleset.duration, state.elapsedSec - deltaRemainingSec),
  )
  state.remainingSec = Math.max(0, state.ruleset.duration - state.elapsedSec)
  log(state, {
    kind: 'effect',
    detail: `time ${deltaRemainingSec > 0 ? '+' : ''}${deltaRemainingSec}s`,
  })
}

function endGame(state: GameState, reason: GameState['endReason']): void {
  state.status = 'ended'
  state.endReason = reason
  log(state, { kind: 'end', detail: reason })
}

// Composable wrapper: drives `tick` on a real setInterval and exposes imperative actions.
export function useGame(setup: GameSetup) {
  const state = reactive(createInitialState(setup)) as GameState
  const runtimes = initTriggerRuntimes(setup.ruleset.triggers, setup.decks)
  const decks = setup.decks

  const handle = ref<number | null>(null)

  function start() {
    if (handle.value !== null) return
    let last = performance.now()
    handle.value = window.setInterval(() => {
      const now = performance.now()
      const dt = (now - last) / 1000
      last = now
      tick(state, runtimes, decks, dt)
      if (state.status === 'ended' && handle.value !== null) {
        window.clearInterval(handle.value)
        handle.value = null
      }
    }, TICK_MS)
  }

  function stop() {
    if (handle.value !== null) {
      window.clearInterval(handle.value)
      handle.value = null
    }
  }

  onScopeDispose(() => stop())

  return {
    state,
    runtimes,
    decks,
    start,
    stop,
    actions: {
      complete: (queueId: string, slotId: number) => completeSlot(state, queueId, slotId),
      acknowledge: (queueId: string, slotId: number) => acknowledgeSlot(state, queueId, slotId),
      pause: () => pauseGame(state),
      resume: () => resumeGame(state),
      giveUp: () => {
        giveUp(state)
        stop()
      },
      addTime: (sec: number) => adjustTime(state, sec),
      fireButton: (triggerIndex: number) => fireButtonTrigger(state, runtimes, decks, triggerIndex),
    },
    buttonTriggers: computed(() =>
      setup.ruleset.triggers
        .map((trigger, index) => ({ trigger, index }))
        .filter((entry) => entry.trigger.kind === 'button'),
    ),
  }
}
