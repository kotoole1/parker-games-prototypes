# overcooked-engine

A Vue 3 + TypeScript app that runs YAML-defined real-life Overcooked-style
games on a TV. You write the rules and cards in YAML, hit **Start**, and play
around the room. The TV shows the timer, the queues of orders / events, the
rules diagram, and a give-up button. When the round ends you can type notes;
the engine writes a playtest file (rules + score + event log + notes) into a
folder you grant once per session, so you can compare iterations later.

There is no backend. Everything runs out of `vite dev` on `localhost`. Rules
YAML is loaded via the browser's File System Access API; deck YAMLs and icons
are bundled into the build from `games/decks/` and `src/assets/icons/`.

## Run it

Requirements: Node 18+, a Chromium-based browser (Chrome/Edge/Arc) for the
File System Access API. Other browsers work but playtest saves fall back to
download-prompts instead of writing into a folder you grant.

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # vitest, 26 engine tests
npm run typecheck    # vue-tsc --noEmit
npm run build        # type-check + production build
```

From the post-game screen: **Select rules…** → pick a file from
`games/rules/` → **Start**. The first save will prompt you to grant a
`playtests/` directory; pick the one in this folder (or anywhere else you like).

In-game controls (below the timer): **−10s** / **pause** / **+10s** /
**give up?**. Spacebar toggles pause/resume.

### The shipped games

All three are designed around the room layout in
`Exported-affine/minimal-playtest.md`: 4 stations spread out, ping-pong-ball
ingredients (color-coded), solo-cup plates, 2–3 players. The rules panel shows
the per-ingredient process — not full orders — so players read orders off
the cards and figure out the sequence.

- **`onion-soup.yaml`** — one recipe, no events. Use this first to feel out
  station timing. Tomato/potato variants and the event source are commented in
  for one-line activation.
- **`gregs-diner.yaml`** — the 5 recipes from the design doc (salad, soup,
  burger, fish wrap, combo plate). One manual event button active; auto-events
  commented.
- **`burger-joint.yaml`** — burger-themed slice of the diner with tips and
  `lose_points` overflow. Same event setup.

## What's in this folder

```
overcooked-engine/
├── src/
│   ├── App.vue                  # screen router (game vs post-game)
│   ├── screens/                 # GameScreen, PostGameScreen
│   ├── components/              # Timer, Queue, RulesPanel, StatsPanel, EventLog
│   │   └── cards/               # OrderCard.vue, EventCard.vue + registry.ts
│   ├── engine/                  # useGame composable, triggers, effects, types
│   │   └── engine.test.ts       # vitest unit tests for all engine behavior
│   ├── io/                      # pickRules, loadBundled (decks+icons), playtests
│   └── assets/icons/            # SVGs referenced by name from rules + decks
├── games/
│   ├── rules/                   # rulesets you pick from the file picker
│   │                            #   onion-soup.yaml, gregs-diner.yaml, burger-joint.yaml
│   └── decks/                   # *.yaml, bundled at build time:
│                                #   *-orders.yaml (one per game)
│                                #   simple-fires, advanced-fires
│                                #   simple-obstacles, advanced-obstacles
│                                #   simple-quests, advanced-quests
└── playtests/                   # output, written via FS Access API
```

To add a new card type: drop a Vue component in `src/components/cards/` and
register it in `cards/registry.ts`. To add icons: drop an SVG/PNG in
`src/assets/icons/` and reference it by stem name in your YAML. To add a new
ruleset or deck: drop a YAML file in `games/rules/` or `games/decks/`.

## Writing a ruleset

A ruleset is a single YAML file. The user picks one at the start of each
round. Here's `gregs-diner.yaml` lightly annotated — most fields are
self-explanatory; the inline comments point at the things that aren't:

```yaml
title: "Greg's Diner"
duration: 360                            # seconds
stats:                                   # extra counters; score/succeeded/failed are built in
  - { name: tips, label: "Tips", initial: 0 }
queues:
  - id: orders
    size: 3
    on_full: fail_oldest                 # drop | fail_oldest | lose_points | game_over
    start_with:                          # pre-fill the queue at game start
      from: simple-diner-orders.yaml
      cards: [simple-salad, onion-soup, burger]
  - id: events
    size: 2
    on_full: drop
rules:                                   # rendered into the rules panel
  - icon_row: [red, arrow, chop, arrow, cook, arrow, plate]
  - icon_row: [green, arrow, chop, arrow, plate]
  - text: "Cutting board 30s · Stove 60s · Sink 10s/plate."
triggers:
  - kind: interval                       # spawn on a timer
    every: 25
    deck: simple-diner-orders.yaml       # single deck (string)
    queue: orders
  - kind: button                         # renders a + button on the queue's header
    label: "Spawn order"
    deck: simple-diner-orders.yaml
    queue: orders
  - kind: button
    label: "Spawn event"
    deck: [simple-fires.yaml, simple-obstacles.yaml, simple-quests.yaml]  # combined → shuffled together
    queue: events
```

**Queue full behaviors:** `drop` silently discards the new card; `fail_oldest`
counts the oldest as failed and the new one takes its slot; `lose_points`
discards the new card and subtracts `on_full_points: N` from the score;
`game_over` ends the round immediately.

**`start_with`** pre-fills a queue at game start. Either pick specific cards
by id (`cards: [a, b]`) or pull `random: N` from the listed deck(s). `from:`
takes a single filename or a list (combined into one pool).

**Combined decks** (a list for `deck:`) are merged into one shuffled draw
pool — useful for "any random fire/obstacle/quest" event sources.

**Rules panel** renders each item as a pill in the top-right. Two pill kinds:
- `icon_row: [name, name, ...]` — each token resolves to
  `src/assets/icons/<name>.svg` if one exists (e.g. `red`, `green`, `arrow`),
  or renders as plain text if not (e.g. `Onion`, `CHOP`). So mix:
  `[yellow, Onion, arrow, CHOP, arrow, COOK]` reads as 🟡 Onion → CHOP → COOK.
- `text: "..."` — italic pill for plain notes.

Show the *process per ingredient*, not full orders — players read orders off
the cards. Order cards show only ingredient balls, no station icons.

## Writing a deck

A deck file lives in `games/decks/` and is referenced by name from a
ruleset's `triggers[].deck`. Decks are **shuffled by default** — each draw
is independent and weighted by each card's `weight` field (default 1). Add
`scripted: true` at the top level to draw in insertion order and loop
forever instead (good for tutorial sequences or deterministic test
rulesets — `weight` is ignored on scripted decks). Top-level `defaults:`
are shallow-merged into every card (per-card fields win); usually you pin
`type:` there.

```yaml
# scripted: true                 # uncomment to draw in fixed order and loop
defaults:
  type: order
cards:
  - id: cheese-burger
    title: Cheese Burger
    weight: 3                    # appears ~3× as often as a default card
```

```yaml
# scripted: true                 # uncomment to draw in fixed order and loop
defaults:
  type: order
cards:
  - id: simple-salad
    ...
```

### Order cards

Completing always adds 1 to `succeeded` and `points` to `score`; failing
always adds 1 to `failed`. `on_complete` / `on_fail` effects stack on top.

```yaml
defaults:
  type: order
cards:
  - id: cheese-burger
    title: Cheese Burger
    ingredients: [red, plus, yellow, plus, white, arrow, chop, arrow, cook, arrow, plate]
    countdown: 100               # optional; fail when it hits 0
    points: 14
    on_complete:
      stat_change: { tips: 1 }   # any ruleset stat, plus score/succeeded/failed
  - id: classic-burger
    title: Classic Burger
    ingredients: [red, plus, white, arrow, chop, arrow, cook, arrow, plate]
    countdown: 90
    points: 10
    on_fail:
      stat_change: { score: -2 } # extra penalty on top of failed+=1
```

### Event cards

Events have two phases. Phase 1 shows `text_before_acknowledge` and a
**Done** button. After **Done**, phase 2 shows `text`, starts any `countdown`,
and shows a **Complete** button if `complete: true`. Effects fire on the
countdown (`on_timer`) or on manual completion (`on_complete`).

**Colors:** `color:` takes a palette name (`red`, `orange`, `yellow`,
`green`, `blue`, `purple`, `slate`) or any CSS color string for one-offs.
Convention in the shipped decks: red = fires, orange = obstacles,
blue = quests, green = resolved/success, purple = special.

The three deck families in `games/decks/`:

- **`*-fires.yaml`** — deal-with-it-before-timeout. `complete: true` + an
  `on_timer` penalty: clear it in time or pay.
- **`*-obstacles.yaml`** — annoy-until-timeout. Just `countdown` + no
  Complete button. The inconvenience is the cost.
- **`*-quests.yaml`** — do-it-for-reward. `complete: true` + an `on_complete`
  reward. Timer just bounds the window.

```yaml
defaults:
  type: event
cards:
  - id: oven-on-fire                       # a "fire"
    title: Oven on fire!
    text_before_acknowledge: STOP cooking — pull every ball off the stove right now.
    text: Two players clap above the stove 10 times in unison, then press Complete.
    color: red                             # palette name (or any CSS color)
    acknowledge: true                      # phase-1 Done button
    complete: true                         # phase-2 Complete button
    countdown: 45                          # starts after acknowledge
    on_timer:
      stat_change: { score: -8 }           # penalty if they don't make it
      replace_with:                        # inline card; takes the same slot, no extra capacity
        type: event
        title: Stove back online
        color: green
        text_before_acknowledge: Stove is back. You ate the loss.
        acknowledge: true
    on_complete:
      replace_with:
        type: event
        title: Fire out
        color: green
        text_before_acknowledge: Stove back online — get cooking.
        acknowledge: true

  - id: backwards-day                      # an "obstacle"
    title: Backwards day
    text_before_acknowledge: New union rule.
    text: Everyone walks backward for the next 45 seconds.
    color: orange
    acknowledge: true
    countdown: 45                          # no complete button — endure until timeout

  - id: speed-run                          # a "quest"
    title: Speed run — 2 orders in 60s
    text_before_acknowledge: 60-second window opens on acknowledge.
    text: Press Complete the moment the second order goes out → +6.
    color: blue
    acknowledge: true
    complete: true
    countdown: 60
    on_complete:
      stat_change: { score: 6 }
```

## Effects

`stat_change` and `replace_with` are the two building blocks; any effect
slot (`on_complete`, `on_fail`, `on_timer`) can have either or both.

- `stat_change: { score: 5, tips: 1, ... }` — additive delta. Any key in
  `ruleset.stats[].name` plus the always-present `score`, `succeeded`,
  `failed`. Negative numbers work.
- `replace_with: { ...inline card... }` — replaces the current slot with a
  fully-defined card. Does not consume queue capacity, doesn't shift
  neighbors. Useful for chained events ("oven broke" → "oven works again").

## Playtest output

The moment a round ends, the engine writes a playtest YAML to your granted
directory as `YYYYMMDD-HHMM-<rulesBasename>-<score|aborted>.yaml`. When you
type notes on the post-game screen and press **Start**, the same file is
overwritten with the notes attached. So even if you close the tab before
starting a new round, the file is already on disk.

Each playtest contains: timestamp, score, end reason, final stats, notes,
the full event log with `t:` seconds-from-start, and a verbatim copy of the
ruleset text. The verbatim copy is the important part — if you tweak the
ruleset between rounds, each playtest still records exactly what you ran.

The post-game screen pre-selects the rules file you just played, so you can
keep iterating without re-picking. The file is re-read from disk at **Start**,
so editing the rules YAML between rounds takes effect on the next round.

## Testing

`npm test` runs the 23 engine unit tests in `src/engine/engine.test.ts`. They
cover tick / pause / resume, both trigger kinds, scripted-vs-shuffled deck
draws, combined-deck draws, queue `start_with` (random + chosen), all four
queue-full behaviors, order completion + failure, event two-phase acknowledge
flow, `replace_with` slot preservation, deck-level defaults, both end
conditions, and the playtest filename helper.

There aren't component tests yet — UI changes get a manual smoke test
through the dev server.
