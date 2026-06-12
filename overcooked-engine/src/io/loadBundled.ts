import yaml from 'js-yaml'
import type { Deck } from '../engine/types'

// Bundle every deck YAML in games/decks at build time. Each file is imported as
// raw text and parsed lazily on first use.
const deckSources = import.meta.glob('/games/decks/*.yaml', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

// Park the cache on import.meta.hot.data so the SAME object survives across
// hot-replaces. The old module's exported functions close over the old
// `deckCache` binding, but that binding points to this same shared object —
// so when we mutate it in place, stale `allDecks` references still see the
// fresh content.
const deckCache: Record<string, Deck> = import.meta.hot?.data.deckCache ?? {}
if (import.meta.hot) import.meta.hot.data.deckCache = deckCache

// Refill in place: clear then repopulate.
for (const k of Object.keys(deckCache)) delete deckCache[k]
for (const [path, raw] of Object.entries(deckSources)) {
  const name = path.split('/').pop()!
  try {
    deckCache[name] = yaml.load(raw) as Deck
  } catch (err) {
    // A YAML save-in-progress can land here mid-edit. Skip the bad one;
    // the rest of the decks still load. The error overlay tells the user.
    console.warn(`failed to parse deck ${name}:`, err)
  }
}

export function getDeck(filename: string): Deck | undefined {
  return deckCache[filename]
}

export function listDecks(): string[] {
  return Object.keys(deckCache)
}

export function allDecks(): Record<string, Deck> {
  return { ...deckCache }
}

// Same pattern for icons: a basename → URL map.
const iconModules = import.meta.glob('/src/assets/icons/*', { eager: true }) as Record<
  string,
  { default: string }
>
// Same in-place pattern for icons (see deckCache comment above).
const iconMap: Record<string, string> = import.meta.hot?.data.iconMap ?? {}
if (import.meta.hot) import.meta.hot.data.iconMap = iconMap

for (const k of Object.keys(iconMap)) delete iconMap[k]
for (const [path, mod] of Object.entries(iconModules)) {
  const base = path.split('/').pop()!
  const stem = base.replace(/\.[^.]+$/, '')
  iconMap[stem] = mod.default
  iconMap[base] = mod.default
}

export function iconUrl(name: string): string | undefined {
  return iconMap[name]
}

// HMR firewall: this module owns its own re-evaluation when a bundled deck
// YAML (or icon) changes on disk. Without this, Vite invalidates every
// importer up the chain — including App.vue — which tears down the running
// game's reactive state. The shared cache objects (above) ensure stale
// `allDecks` / `iconUrl` references still see the refreshed data, so the
// next game start picks up the new content without disturbing the current
// round (which captured its own deck snapshot at start).
if (import.meta.hot) {
  import.meta.hot.accept()
}
