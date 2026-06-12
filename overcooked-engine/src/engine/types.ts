// Public schema types for ruleset YAML and runtime state.
// Game rules YAML is parsed straight into `Ruleset`; deck YAML files into `Deck`.

export type CardType = 'order' | 'event'

export interface StatChange {
  [stat: string]: number
}

export interface Effect {
  stat_change?: StatChange
  replace_with?: AnyCard
}

export interface OrderCard {
  type: 'order'
  id?: string
  title: string
  ingredients?: string[]
  countdown?: number
  points?: number
  // Relative draw probability in shuffled decks. Default 1. Ignored when the
  // deck is scripted.
  weight?: number
  on_complete?: Effect
  on_fail?: Effect
}

export interface EventCard {
  type: 'event'
  id?: string
  title: string
  text?: string
  text_before_acknowledge?: string
  color?: string
  acknowledge?: boolean
  complete?: boolean
  countdown?: number
  weight?: number
  on_complete?: Effect
  on_timer?: Effect
}

export type AnyCard = OrderCard | EventCard

export interface Deck {
  // Default: cards are shuffled and reshuffled on exhaustion. With scripted: true,
  // cards are drawn in the order they appear and the sequence loops.
  scripted?: boolean
  defaults?: Partial<AnyCard> & { type?: CardType }
  cards: AnyCard[]
}

export type QueueFullBehavior = 'drop' | 'fail_oldest' | 'game_over' | 'lose_points'

// Pre-fill a queue at game start. Either pull N random cards from `from`,
// or specify exact card ids in `cards` (looked up in `from`).
export interface QueueStart {
  from: string | string[]
  random?: number
  cards?: string[]
}

export interface QueueDef {
  id: string
  size: number
  on_full: QueueFullBehavior
  on_full_points?: number
  start_with?: QueueStart
}

// Triggers can name a single deck (string) or a list of decks shuffled together.
export type DeckRef = string | string[]

export interface IntervalTrigger {
  kind: 'interval'
  every: number
  deck: DeckRef
  queue: string
}

export interface ButtonTrigger {
  kind: 'button'
  label: string
  deck: DeckRef
  queue: string
}

export type Trigger = IntervalTrigger | ButtonTrigger

export interface ExtraStatDef {
  name: string
  label?: string
  initial?: number
}

export interface RuleCardIconRow {
  icon_row: string[]
  text?: never
}
export interface RuleCardText {
  text: string
  icon_row?: never
}
export type RuleCard = RuleCardIconRow | RuleCardText

export interface Ruleset {
  title: string
  duration: number
  stats?: ExtraStatDef[]
  queues: QueueDef[]
  rules?: RuleCard[]
  triggers: Trigger[]
}

// ------- runtime state -------

export interface CardSlot {
  slotId: number              // stable id within the queue
  card: AnyCard
  acknowledged: boolean       // for event cards
  countdownRemaining?: number // counts down only when relevant (post-ack for events)
}

export interface QueueState {
  id: string
  size: number
  slots: (CardSlot | null)[]  // fixed-length array; null = empty slot
}

export type LogKind =
  | 'spawn'
  | 'complete'
  | 'fail'
  | 'acknowledge'
  | 'replace'
  | 'drop'
  | 'queue_full'
  | 'effect'
  | 'pause'
  | 'resume'
  | 'give_up'
  | 'end'

export interface LogEntry {
  t: number                   // elapsed seconds at time of event
  kind: LogKind
  queue?: string
  card?: string               // card id or title
  detail?: string
  points?: number
}

export type EndReason = 'time' | 'aborted' | 'lost'

export interface GameStats {
  score: number
  succeeded: number
  failed: number
  [k: string]: number
}

export interface GameState {
  ruleset: Ruleset
  rulesetRawText: string
  rulesetFilename: string
  status: 'running' | 'paused' | 'ended'
  elapsedSec: number
  remainingSec: number
  queues: Record<string, QueueState>
  stats: GameStats
  log: LogEntry[]
  endReason?: EndReason
}
