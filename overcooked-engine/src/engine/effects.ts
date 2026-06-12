import type { Effect, GameState, AnyCard, CardSlot, LogEntry } from './types'

let nextSlotId = 1
export function newSlotId(): number {
  return nextSlotId++
}

export function makeSlot(card: AnyCard): CardSlot {
  const slot: CardSlot = {
    slotId: newSlotId(),
    card,
    acknowledged: card.type === 'event' ? !(card.acknowledge ?? false) : true,
  }
  // Order cards start their countdown immediately; event cards wait until acknowledged.
  if (card.type === 'order' && card.countdown !== undefined) {
    slot.countdownRemaining = card.countdown
  } else if (card.type === 'event' && card.countdown !== undefined && slot.acknowledged) {
    slot.countdownRemaining = card.countdown
  }
  return slot
}

export function applyStatChange(state: GameState, delta: Record<string, number>): void {
  for (const [k, v] of Object.entries(delta)) {
    state.stats[k] = (state.stats[k] ?? 0) + v
  }
}

export function log(state: GameState, entry: Omit<LogEntry, 't'>): void {
  state.log.push({ t: Number(state.elapsedSec.toFixed(2)), ...entry })
}

// Apply an Effect (on_complete / on_fail / on_timer). Returns a replacement slot if
// the effect specified `replace_with`, or undefined otherwise. Caller decides what
// to do with it (slot in place vs. drop the original).
export function applyEffect(
  state: GameState,
  effect: Effect | undefined,
  context: { queue: string; card: string },
): CardSlot | undefined {
  if (!effect) return undefined
  if (effect.stat_change) {
    applyStatChange(state, effect.stat_change)
    log(state, { kind: 'effect', queue: context.queue, card: context.card, detail: JSON.stringify(effect.stat_change) })
  }
  if (effect.replace_with) {
    return makeSlot(effect.replace_with)
  }
  return undefined
}

// For tests so each test starts from a clean slot-id counter.
export function _resetSlotIdForTests(): void {
  nextSlotId = 1
}
