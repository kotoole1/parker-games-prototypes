<script setup lang="ts">
import type { RuleCard } from '../engine/types'
import IconGlyph from './IconGlyph.vue'

defineProps<{
  rules: RuleCard[] | undefined
}>()
</script>

<template>
  <div class="rules" v-if="rules && rules.length">
    <div
      v-for="(rule, i) in rules"
      :key="i"
      class="pill"
      :class="rule.icon_row ? 'pill-row' : 'pill-text'"
    >
      <template v-if="rule.icon_row">
        <IconGlyph v-for="(name, j) in rule.icon_row" :key="j" :name="name" />
      </template>
      <template v-else-if="rule.text">{{ rule.text }}</template>
    </div>
  </div>
  <div v-else class="rules empty">
    <div class="hint">No rules diagram in this ruleset.</div>
  </div>
</template>

<style scoped>
.rules {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-content: flex-start;
  height: 100%;
  overflow: auto;
}
.pill {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.5rem 0.9rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid #3b4150;
  font-size: 1.05rem;
  line-height: 1.1;
  white-space: nowrap;
}
.pill-row :deep(.icon) {
  width: 1.6rem;
  height: 1.6rem;
}
.pill-row :deep(.icon-text) {
  font-size: 1.05rem;
  letter-spacing: 0.04em;
}
.pill-text {
  background: rgba(255, 255, 255, 0.025);
  color: var(--fg-soft);
  font-size: 0.95rem;
  font-style: italic;
  letter-spacing: 0.02em;
}
.empty .hint {
  color: var(--fg-dim);
  font-style: italic;
}
</style>
