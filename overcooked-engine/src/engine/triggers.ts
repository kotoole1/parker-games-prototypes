import type {
  GameState,
  Trigger,
  Deck,
  DeckRef,
  AnyCard,
  QueueState,
} from './types'
import { applyEffect, log, makeSlot } from './effects'

// Per-trigger runtime state. The card pool is resolved at init time from one or
// more deck files. Scripted decks step through the pool in insertion order and
// loop forever; shuffled decks do weighted independent draws (each pull is
// independent, weighted by card.weight — repeats are possible).
export interface TriggerRuntime {
  trigger: Trigger
  nextFireSec?: number
  pool: AnyCard[]
  scripted: boolean
  scriptedIndex: number
}

function applyDeckDefaults(card: AnyCard, deck: Deck): AnyCard {
  if (!deck.defaults) return card
  return { ...deck.defaults, ...card } as AnyCard
}

function deckNames(ref: DeckRef): string[] {
  return Array.isArray(ref) ? ref : [ref]
}

// Build a draw pool by concatenating all named decks. A trigger that names one
// scripted deck stays scripted (fixed order, looping). Lists of decks always
// shuffle — combining and scripting don't mix.
function resolvePool(
  ref: DeckRef,
  decks: Record<string, Deck>,
): { pool: AnyCard[]; scripted: boolean; missing: string[] } {
  const names = deckNames(ref)
  const missing: string[] = []
  const pool: AnyCard[] = []
  let scripted = false
  for (const name of names) {
    const deck = decks[name]
    if (!deck) {
      missing.push(name)
      continue
    }
    if (names.length === 1 && deck.scripted) scripted = true
    for (const card of deck.cards) pool.push(applyDeckDefaults(card, deck))
  }
  return { pool, scripted, missing }
}

// Pick one index from `cards` weighted by card.weight (default 1). Independent
// draws — caller decides whether to allow repeats. Zero/negative weights act
// like weight 0 (never picked unless all weights are zero, then uniform fallback).
function weightedPickIndex(cards: AnyCard[]): number {
  const weights = cards.map((c) => Math.max(0, c.weight ?? 1))
  const total = weights.reduce((a, b) => a + b, 0)
  if (total <= 0) return Math.floor(Math.random() * cards.length)
  let r = Math.random() * total
  for (let i = 0; i < weights.length; i++) {
    if (r < weights[i]) return i
    r -= weights[i]
  }
  return cards.length - 1
}

export function initTriggerRuntimes(
  triggers: Trigger[],
  decks: Record<string, Deck>,
): TriggerRuntime[] {
  return triggers.map((trigger) => {
    const { pool, scripted } = resolvePool(trigger.deck, decks)
    return {
      trigger,
      nextFireSec: trigger.kind === 'interval' ? trigger.every : undefined,
      pool,
      scripted,
      scriptedIndex: 0,
    }
  })
}

function drawNextCard(runtime: TriggerRuntime): AnyCard | undefined {
  if (runtime.pool.length === 0) return undefined
  if (runtime.scripted) {
    const card = runtime.pool[runtime.scriptedIndex]
    runtime.scriptedIndex = (runtime.scriptedIndex + 1) % runtime.pool.length
    return card
  }
  return runtime.pool[weightedPickIndex(runtime.pool)]
}

export function tickIntervalTriggers(
  state: GameState,
  runtimes: TriggerRuntime[],
  _decks: Record<string, Deck>,
): void {
  for (const rt of runtimes) {
    if (rt.trigger.kind !== 'interval') continue
    while (rt.nextFireSec !== undefined && state.elapsedSec >= rt.nextFireSec) {
      fireTrigger(state, rt)
      rt.nextFireSec += rt.trigger.every
    }
  }
}

export function fireButtonTrigger(
  state: GameState,
  runtimes: TriggerRuntime[],
  _decks: Record<string, Deck>,
  triggerIndex: number,
): void {
  const rt = runtimes[triggerIndex]
  if (!rt || rt.trigger.kind !== 'button') return
  fireTrigger(state, rt)
}

function fireTrigger(state: GameState, runtime: TriggerRuntime): void {
  const queue = state.queues[runtime.trigger.queue]
  if (!queue) {
    log(state, { kind: 'queue_full', detail: `unknown queue ${runtime.trigger.queue}` })
    return
  }
  const card = drawNextCard(runtime)
  if (!card) {
    log(state, {
      kind: 'queue_full',
      detail: `empty deck pool for trigger → ${deckNames(runtime.trigger.deck).join(', ')}`,
    })
    return
  }
  enqueueCard(state, queue, card)
}

export function enqueueCard(state: GameState, queue: QueueState, card: AnyCard): void {
  const emptyIdx = queue.slots.findIndex((s) => s === null)
  if (emptyIdx !== -1) {
    const slot = makeSlot(card)
    queue.slots[emptyIdx] = slot
    log(state, { kind: 'spawn', queue: queue.id, card: card.id ?? card.title })
    return
  }
  handleQueueFull(state, queue, card)
}

function handleQueueFull(state: GameState, queue: QueueState, incoming: AnyCard): void {
  const def = state.ruleset.queues.find((q) => q.id === queue.id)
  if (!def) return
  log(state, { kind: 'queue_full', queue: queue.id, card: incoming.id ?? incoming.title })
  switch (def.on_full) {
    case 'drop':
      log(state, { kind: 'drop', queue: queue.id, card: incoming.id ?? incoming.title })
      return
    case 'fail_oldest': {
      const oldest = queue.slots[0]
      if (oldest) {
        state.stats.failed += 1
        const onFail = oldest.card.type === 'order' ? oldest.card.on_fail : undefined
        applyEffect(state, onFail, { queue: queue.id, card: oldest.card.id ?? oldest.card.title })
        log(state, { kind: 'fail', queue: queue.id, card: oldest.card.id ?? oldest.card.title, detail: 'forced out by full queue' })
      }
      for (let i = 0; i < queue.slots.length - 1; i++) {
        queue.slots[i] = queue.slots[i + 1]
      }
      queue.slots[queue.slots.length - 1] = makeSlot(incoming)
      log(state, { kind: 'spawn', queue: queue.id, card: incoming.id ?? incoming.title })
      return
    }
    case 'lose_points': {
      const lose = def.on_full_points ?? 0
      state.stats.score -= lose
      log(state, { kind: 'effect', queue: queue.id, detail: `queue full → score -${lose}` })
      log(state, { kind: 'drop', queue: queue.id, card: incoming.id ?? incoming.title })
      return
    }
    case 'game_over':
      state.status = 'ended'
      state.endReason = 'lost'
      log(state, { kind: 'end', detail: `queue ${queue.id} overflowed (game_over)` })
      return
  }
}

// Resolve the cards a queue's `start_with` produces (used by createInitialState).
// `cards: [id, ...]` looks each id up across the combined `from` decks (preserving order).
// `random: N` shuffles the combined pool and picks N distinct cards.
export function resolveStartCards(
  start: { from: DeckRef; random?: number; cards?: string[] },
  decks: Record<string, Deck>,
): AnyCard[] {
  const { pool, missing } = resolvePool(start.from, decks)
  if (missing.length > 0) {
    console.warn(`start_with: unknown deck(s) ${missing.join(', ')}`)
  }
  if (start.cards) {
    return start.cards.flatMap((id) => {
      const found = pool.find((c) => c.id === id)
      if (!found) console.warn(`start_with: no card with id "${id}" in ${deckNames(start.from).join(', ')}`)
      return found ? [found] : []
    })
  }
  if (start.random && start.random > 0) {
    // Distinct weighted picks: pick by weight, then exclude and repeat.
    const remaining = pool.slice()
    const picks: AnyCard[] = []
    const want = Math.min(start.random, remaining.length)
    for (let i = 0; i < want; i++) {
      const idx = weightedPickIndex(remaining)
      picks.push(remaining[idx])
      remaining.splice(idx, 1)
    }
    return picks
  }
  return []
}
