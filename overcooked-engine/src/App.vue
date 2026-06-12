<script setup lang="ts">
import { shallowRef } from 'vue'
import GameScreen from './screens/GameScreen.vue'
import PostGameScreen from './screens/PostGameScreen.vue'
import type { GameSetup } from './engine/useGame'
import type { GameState } from './engine/types'
import type { PickedRuleset } from './io/pickRules'
import { reloadPickedRuleset } from './io/pickRules'
import { savePlaytest, type PlaytestPayload } from './io/playtests'
import { allDecks } from './io/loadBundled'

const setup = shallowRef<GameSetup | null>(null)
const previousState = shallowRef<GameState | null>(null)
// Carry the picked-ruleset across rounds so the next post-game screen can
// pre-select the same file (re-reading it at Start so the user can tweak
// rules between rounds without re-picking).
const lastPicked = shallowRef<PickedRuleset | null>(null)
// State the playtest file was last written with. Used so notes typed before
// Start update the same file rather than producing a second one.
const savedPlaytest = shallowRef<{ filename: string; when: Date } | null>(null)

async function onStart(payload: { picked: PickedRuleset; notes: string }) {
  // Update the previous playtest file with the player's notes before we move on.
  if (previousState.value && savedPlaytest.value) {
    await tryWritePlaytest({
      state: previousState.value,
      notes: payload.notes,
      when: savedPlaytest.value.when,
    }, savedPlaytest.value.filename)
  }
  // Re-read the rules file in case it was edited between picking and start.
  const fresh = await reloadPickedRuleset(payload.picked)
  lastPicked.value = fresh
  setup.value = {
    ruleset: fresh.ruleset,
    rulesetRawText: fresh.rawText,
    rulesetFilename: fresh.filename,
    decks: allDecks(),
  }
}

async function onEnded(state: GameState) {
  previousState.value = state
  setup.value = null
  // Save immediately, no notes yet — overwrite when notes arrive.
  const when = new Date()
  const result = await tryWritePlaytest({ state, notes: '', when })
  if (result) savedPlaytest.value = { filename: result.name, when }
}

async function tryWritePlaytest(payload: PlaytestPayload, filename?: string) {
  try {
    return await savePlaytest(payload, filename ? { filename } : {})
  } catch (err) {
    console.warn('playtest save failed:', err)
    return null
  }
}
</script>

<template>
  <GameScreen v-if="setup" :setup="setup" @ended="onEnded" />
  <PostGameScreen
    v-else
    :previous-state="previousState"
    :previous-picked="lastPicked"
    @start="onStart"
  />
</template>
