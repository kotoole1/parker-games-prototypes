import { describe, it, expect, beforeEach } from 'vitest'
import {
  createInitialState,
  tick,
  completeSlot,
  acknowledgeSlot,
  pauseGame,
  resumeGame,
  giveUp,
  adjustTime,
} from './useGame'
import { _resetSlotIdForTests } from './effects'
import { initTriggerRuntimes, fireButtonTrigger, enqueueCard } from './triggers'
import { playtestFilename } from '../io/playtests'
import type {
  Ruleset,
  Deck,
  OrderCard,
  EventCard,
  AnyCard,
  GameState,
  QueueFullBehavior,
} from './types'

function makeRuleset(overrides: Partial<Ruleset> = {}): Ruleset {
  return {
    title: 'Test',
    duration: 100,
    queues: [{ id: 'q', size: 3, on_full: 'drop' }],
    triggers: [],
    ...overrides,
  }
}

function makeDeck(cards: AnyCard[], opts: { scripted?: boolean } = {}): Deck {
  return { cards, ...opts }
}

function order(id: string, opts: Partial<OrderCard> = {}): OrderCard {
  return { type: 'order', id, title: id, ...opts }
}

function event(id: string, opts: Partial<EventCard> = {}): EventCard {
  return { type: 'event', id, title: id, ...opts }
}

function newSetup(ruleset: Ruleset, decks: Record<string, Deck> = {}) {
  const state = createInitialState({
    ruleset,
    rulesetRawText: '',
    rulesetFilename: 'rules.yaml',
    decks,
  })
  const runtimes = initTriggerRuntimes(ruleset.triggers, decks)
  return { state, runtimes, decks }
}

beforeEach(() => {
  _resetSlotIdForTests()
})

describe('tick + remaining time', () => {
  it('decreases remainingSec by dt each tick', () => {
    const { state, runtimes, decks } = newSetup(makeRuleset({ duration: 10 }))
    for (let i = 0; i < 30; i++) tick(state, runtimes, decks, 0.1)
    expect(state.elapsedSec).toBeCloseTo(3, 5)
    expect(state.remainingSec).toBeCloseTo(7, 5)
  })
})

describe('pause / resume', () => {
  it('freezes time and card countdowns', () => {
    const ruleset = makeRuleset({ duration: 60 })
    const { state, runtimes, decks } = newSetup(ruleset)
    enqueueCard(state, state.queues.q, order('a', { countdown: 30 }))
    for (let i = 0; i < 50; i++) tick(state, runtimes, decks, 0.1) // 5s
    const remainingBefore = state.remainingSec
    const cdBefore = state.queues.q.slots[0]!.countdownRemaining
    pauseGame(state)
    for (let i = 0; i < 100; i++) tick(state, runtimes, decks, 0.1) // ignored
    expect(state.remainingSec).toBeCloseTo(remainingBefore, 5)
    expect(state.queues.q.slots[0]!.countdownRemaining).toBeCloseTo(cdBefore!, 5)
    resumeGame(state)
    for (let i = 0; i < 20; i++) tick(state, runtimes, decks, 0.1) // 2s more
    expect(state.queues.q.slots[0]!.countdownRemaining).toBeCloseTo(cdBefore! - 2, 5)
  })
})

describe('interval trigger', () => {
  it('fires on schedule', () => {
    const ruleset = makeRuleset({
      triggers: [{ kind: 'interval', every: 5, deck: 'd.yaml', queue: 'q' }],
    })
    const decks = { 'd.yaml': makeDeck([order('a'), order('b'), order('c')]) }
    const { state, runtimes } = newSetup(ruleset, decks)
    for (let i = 0; i < 11; i++) tick(state, runtimes, decks, 0.5) // 5.5s
    expect(state.queues.q.slots.filter((s) => s).length).toBe(1)
    for (let i = 0; i < 10; i++) tick(state, runtimes, decks, 0.5) // 10.5s
    expect(state.queues.q.slots.filter((s) => s).length).toBe(2)
  })
})

describe('button trigger', () => {
  it('fires only on demand', () => {
    const ruleset = makeRuleset({
      triggers: [{ kind: 'button', label: 'go', deck: 'd.yaml', queue: 'q' }],
    })
    const decks = { 'd.yaml': makeDeck([order('a')]) }
    const { state, runtimes } = newSetup(ruleset, decks)
    for (let i = 0; i < 100; i++) tick(state, runtimes, decks, 0.1)
    expect(state.queues.q.slots.filter((s) => s).length).toBe(0)
    fireButtonTrigger(state, runtimes, decks, 0)
    expect(state.queues.q.slots.filter((s) => s).length).toBe(1)
  })
})

describe('deck draw', () => {
  it('scripted decks draw in order and loop', () => {
    const ruleset = makeRuleset({
      queues: [{ id: 'q', size: 10, on_full: 'drop' }],
      triggers: [{ kind: 'button', label: 'go', deck: 'd.yaml', queue: 'q' }],
    })
    const decks = {
      'd.yaml': makeDeck([order('a'), order('b'), order('c')], { scripted: true }),
    }
    const { state, runtimes } = newSetup(ruleset, decks)
    for (let i = 0; i < 7; i++) fireButtonTrigger(state, runtimes, decks, 0)
    const ids = state.queues.q.slots.filter((s) => s).map((s) => s!.card.id)
    expect(ids).toEqual(['a', 'b', 'c', 'a', 'b', 'c', 'a'])
  })

  it('default (shuffled) decks pull cards from the configured pool', () => {
    const ruleset = makeRuleset({
      queues: [{ id: 'q', size: 200, on_full: 'drop' }],
      triggers: [{ kind: 'button', label: 'go', deck: 'd.yaml', queue: 'q' }],
    })
    const decks = { 'd.yaml': makeDeck([order('a'), order('b'), order('c'), order('d')]) }
    const { state, runtimes } = newSetup(ruleset, decks)
    for (let i = 0; i < 200; i++) fireButtonTrigger(state, runtimes, decks, 0)
    const ids = new Set(state.queues.q.slots.filter((s) => s).map((s) => s!.card.id))
    expect(ids).toEqual(new Set(['a', 'b', 'c', 'd']))
  })

  it('combined decks merge cards across files', () => {
    const ruleset = makeRuleset({
      queues: [{ id: 'q', size: 200, on_full: 'drop' }],
      triggers: [{ kind: 'button', label: 'go', deck: ['a.yaml', 'b.yaml'], queue: 'q' }],
    })
    const decks = {
      'a.yaml': makeDeck([order('a1'), order('a2')]),
      'b.yaml': makeDeck([order('b1'), order('b2')]),
    }
    const { state, runtimes } = newSetup(ruleset, decks)
    for (let i = 0; i < 200; i++) fireButtonTrigger(state, runtimes, decks, 0)
    const ids = new Set(state.queues.q.slots.filter((s) => s).map((s) => s!.card.id))
    expect(ids).toEqual(new Set(['a1', 'a2', 'b1', 'b2']))
  })

  it('weight biases shuffled draws (heavy card dominates)', () => {
    const ruleset = makeRuleset({
      queues: [{ id: 'q', size: 500, on_full: 'drop' }],
      triggers: [{ kind: 'button', label: 'go', deck: 'd.yaml', queue: 'q' }],
    })
    const decks = {
      'd.yaml': makeDeck([order('heavy', { weight: 9 }), order('light', { weight: 1 })]),
    }
    const { state, runtimes } = newSetup(ruleset, decks)
    for (let i = 0; i < 500; i++) fireButtonTrigger(state, runtimes, decks, 0)
    const ids = state.queues.q.slots.filter((s) => s).map((s) => s!.card.id!)
    const heavy = ids.filter((id) => id === 'heavy').length
    // Expect ~90% heavy. Loose floor of 75% leaves room for noise.
    expect(heavy / ids.length).toBeGreaterThan(0.75)
  })
})

describe('queue start_with', () => {
  it('pre-fills with chosen card ids in order', () => {
    const decks = { 'orders.yaml': makeDeck([order('a'), order('b'), order('c')]) }
    const ruleset = makeRuleset({
      queues: [
        {
          id: 'q',
          size: 4,
          on_full: 'drop',
          start_with: { from: 'orders.yaml', cards: ['c', 'a'] },
        },
      ],
    })
    const { state } = newSetup(ruleset, decks)
    expect(state.queues.q.slots[0]?.card.id).toBe('c')
    expect(state.queues.q.slots[1]?.card.id).toBe('a')
    expect(state.queues.q.slots[2]).toBeNull()
  })

  it('pre-fills random N from combined decks', () => {
    const decks = {
      'simple.yaml': makeDeck([order('s1'), order('s2')]),
      'spicy.yaml': makeDeck([order('p1'), order('p2')]),
    }
    const ruleset = makeRuleset({
      queues: [
        {
          id: 'q',
          size: 4,
          on_full: 'drop',
          start_with: { from: ['simple.yaml', 'spicy.yaml'], random: 3 },
        },
      ],
    })
    const { state } = newSetup(ruleset, decks)
    const filled = state.queues.q.slots.filter((s) => s)
    expect(filled.length).toBe(3)
    const valid = new Set(['s1', 's2', 'p1', 'p2'])
    for (const slot of filled) expect(valid.has(slot!.card.id!)).toBe(true)
    const ids = filled.map((s) => s!.card.id)
    expect(new Set(ids).size).toBe(3) // distinct
  })
})

describe('order completion', () => {
  it('adds points and increments succeeded', () => {
    const { state } = newSetup(makeRuleset())
    enqueueCard(state, state.queues.q, order('a', { points: 3 }))
    const slotId = state.queues.q.slots[0]!.slotId
    completeSlot(state, 'q', slotId)
    expect(state.stats.succeeded).toBe(1)
    expect(state.stats.score).toBe(3)
    expect(state.queues.q.slots[0]).toBe(null)
  })

  it('on_complete additive on top of defaults', () => {
    const { state } = newSetup(makeRuleset())
    const card = order('a', { points: 2, on_complete: { stat_change: { tips: 2 } } })
    enqueueCard(state, state.queues.q, card)
    completeSlot(state, 'q', state.queues.q.slots[0]!.slotId)
    expect(state.stats.succeeded).toBe(1)
    expect(state.stats.score).toBe(2)
    expect(state.stats.tips).toBe(2)
  })
})

describe('order timeout', () => {
  it('fails the card and applies on_fail', () => {
    const { state, runtimes, decks } = newSetup(makeRuleset({ duration: 60 }))
    enqueueCard(
      state,
      state.queues.q,
      order('a', { countdown: 5, on_fail: { stat_change: { score: -3 } } }),
    )
    for (let i = 0; i < 60; i++) tick(state, runtimes, decks, 0.1) // 6s
    expect(state.stats.failed).toBe(1)
    expect(state.stats.score).toBe(-3)
    expect(state.queues.q.slots[0]).toBe(null)
  })
})

describe('queue full behaviors', () => {
  function fullSetup(behavior: QueueFullBehavior, extra: Partial<Ruleset['queues'][number]> = {}) {
    const ruleset = makeRuleset({
      queues: [{ id: 'q', size: 2, on_full: behavior, ...extra }],
      triggers: [{ kind: 'button', label: 'go', deck: 'd.yaml', queue: 'q' }],
    })
    const decks = {
      'd.yaml': makeDeck([order('a'), order('b'), order('c')], { scripted: true }),
    }
    const ctx = newSetup(ruleset, decks)
    for (let i = 0; i < 3; i++) fireButtonTrigger(ctx.state, ctx.runtimes, decks, 0)
    return ctx
  }

  it('drop: third spawn silently discarded', () => {
    const { state } = fullSetup('drop')
    const ids = state.queues.q.slots.filter((s) => s).map((s) => s!.card.id)
    expect(ids).toEqual(['a', 'b'])
    expect(state.log.some((e) => e.kind === 'drop')).toBe(true)
  })

  it('fail_oldest: oldest counted as failed, new takes slot', () => {
    const { state } = fullSetup('fail_oldest')
    const ids = state.queues.q.slots.filter((s) => s).map((s) => s!.card.id)
    expect(ids).toEqual(['b', 'c'])
    expect(state.stats.failed).toBe(1)
  })

  it('lose_points: score decremented, card dropped', () => {
    const { state } = fullSetup('lose_points', { on_full_points: 5 })
    expect(state.stats.score).toBe(-5)
    expect(state.queues.q.slots.filter((s) => s).map((s) => s!.card.id)).toEqual(['a', 'b'])
  })

  it('game_over: ends the game', () => {
    const { state } = fullSetup('game_over')
    expect(state.status).toBe('ended')
    expect(state.endReason).toBe('lost')
  })
})

describe('event card', () => {
  it('waits for ack before countdown runs', () => {
    const { state, runtimes, decks } = newSetup(makeRuleset({ duration: 60 }))
    enqueueCard(
      state,
      state.queues.q,
      event('e', { acknowledge: true, countdown: 5, on_timer: { stat_change: { score: 7 } } }),
    )
    for (let i = 0; i < 50; i++) tick(state, runtimes, decks, 0.1) // 5s, but not acked
    expect(state.queues.q.slots[0]).not.toBeNull()
    acknowledgeSlot(state, 'q', state.queues.q.slots[0]!.slotId)
    for (let i = 0; i < 60; i++) tick(state, runtimes, decks, 0.1) // 6s, now acked
    expect(state.stats.score).toBe(7)
    expect(state.queues.q.slots[0]).toBeNull()
  })

  it('replace_with keeps the same slot index', () => {
    const { state } = newSetup(makeRuleset())
    enqueueCard(state, state.queues.q, order('a'))
    enqueueCard(
      state,
      state.queues.q,
      event('e', {
        complete: true,
        on_complete: { replace_with: { type: 'event', id: 'follow', title: 'follow' } },
      }),
    )
    const eventSlotId = state.queues.q.slots[1]!.slotId
    completeSlot(state, 'q', eventSlotId)
    expect(state.queues.q.slots[0]?.card.id).toBe('a')
    expect(state.queues.q.slots[1]?.card.id).toBe('follow')
    expect(state.queues.q.slots[2]).toBeNull()
  })
})

describe('deck-level defaults', () => {
  it('cards inherit defaults; explicit overrides win', () => {
    const deck: Deck = {
      scripted: true,
      defaults: { type: 'order', points: 5 } as any,
      cards: [{ id: 'a', title: 'A' } as any, { id: 'b', title: 'B', points: 1 } as any],
    }
    const ruleset = makeRuleset({
      triggers: [{ kind: 'button', label: 'go', deck: 'd.yaml', queue: 'q' }],
    })
    const decks = { 'd.yaml': deck }
    const { state, runtimes } = newSetup(ruleset, decks)
    fireButtonTrigger(state, runtimes, decks, 0)
    fireButtonTrigger(state, runtimes, decks, 0)
    expect((state.queues.q.slots[0]!.card as OrderCard).points).toBe(5)
    expect((state.queues.q.slots[1]!.card as OrderCard).points).toBe(1)
  })
})

describe('adjust time', () => {
  it('+10 adds to remaining and -10 takes it away', () => {
    const { state, runtimes, decks } = newSetup(makeRuleset({ duration: 60 }))
    for (let i = 0; i < 50; i++) tick(state, runtimes, decks, 0.1) // elapsed=5, remaining=55
    adjustTime(state, 10)
    expect(state.remainingSec).toBeCloseTo(60, 5) // capped at duration; elapsed was 5 → 0
    expect(state.elapsedSec).toBeCloseTo(0, 5)
    adjustTime(state, -15)
    expect(state.elapsedSec).toBeCloseTo(15, 5)
    expect(state.remainingSec).toBeCloseTo(45, 5)
  })

  it('clamps to round duration and does not go negative', () => {
    const { state } = newSetup(makeRuleset({ duration: 30 }))
    adjustTime(state, -1000)
    expect(state.elapsedSec).toBe(30)
    expect(state.remainingSec).toBe(0)
  })
})

describe('game end', () => {
  it('ends at time = 0', () => {
    const { state, runtimes, decks } = newSetup(makeRuleset({ duration: 1 }))
    for (let i = 0; i < 20; i++) tick(state, runtimes, decks, 0.1)
    expect(state.status).toBe('ended')
    expect(state.endReason).toBe('time')
  })

  it('give up sets endReason aborted', () => {
    const { state } = newSetup(makeRuleset())
    giveUp(state)
    expect(state.status).toBe('ended')
    expect(state.endReason).toBe('aborted')
  })
})

describe('playtest filename', () => {
  it('uses score for normal end', () => {
    const state = createInitialState({
      ruleset: makeRuleset(),
      rulesetRawText: '',
      rulesetFilename: 'burger-joint.yaml',
      decks: {},
    })
    state.stats.score = 42
    state.endReason = 'time'
    expect(playtestFilename(state)).toMatch(/^\d{8}-\d{4}-burger-joint-42\.yaml$/)
  })

  it('uses aborted token when aborted', () => {
    const state = createInitialState({
      ruleset: makeRuleset(),
      rulesetRawText: '',
      rulesetFilename: 'burger-joint.yaml',
      decks: {},
    })
    state.stats.score = 12
    state.endReason = 'aborted'
    expect(playtestFilename(state)).toMatch(/^\d{8}-\d{4}-burger-joint-aborted\.yaml$/)
  })
})
