<script setup lang="ts">
import { computed } from 'vue'
import type { QueueState, Trigger } from '../engine/types'
import { CARD_COMPONENTS } from './cards/registry'

const props = defineProps<{
  queue: QueueState
  buttonTriggers: { trigger: Trigger; index: number }[]
}>()

const emit = defineEmits<{
  (e: 'complete', queueId: string, slotId: number): void
  (e: 'acknowledge', queueId: string, slotId: number): void
  (e: 'fireButton', triggerIndex: number): void
}>()

const buttonsForQueue = computed(() =>
  props.buttonTriggers.filter((b) => b.trigger.kind === 'button' && b.trigger.queue === props.queue.id),
)
</script>

<template>
  <div class="queue">
    <div class="queue-header">
      <span class="qid">{{ queue.id }}</span>
      <span class="qcount">{{ queue.slots.filter((s) => s).length }} / {{ queue.size }}</span>
      <button
        v-for="b in buttonsForQueue"
        :key="b.index"
        class="subtle button-trigger"
        @click="emit('fireButton', b.index)"
      >
        + {{ b.trigger.kind === 'button' ? b.trigger.label : '' }}
      </button>
    </div>
    <div class="slots">
      <template v-for="(slot, i) in queue.slots" :key="slot?.slotId ?? `empty-${i}`">
        <component
          v-if="slot"
          :is="CARD_COMPONENTS[slot.card.type] ?? 'div'"
          :slot="slot"
          @complete="emit('complete', queue.id, slot.slotId)"
          @acknowledge="emit('acknowledge', queue.id, slot.slotId)"
        />
        <div v-else class="empty-slot"></div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.queue {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.queue-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: var(--fg-soft);
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
.qcount {
  font-variant-numeric: tabular-nums;
  color: var(--fg-dim);
}
.button-trigger {
  margin-left: auto;
  font-size: 0.72rem;
}
.slots {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
  align-items: stretch;
}
.slots > * {
  flex: 0 0 auto;
  display: flex;
}
.empty-slot {
  width: 17rem;
  border: 1px dashed #3b4150;
  border-radius: var(--radius);
  min-height: 13rem;
  opacity: 0.4;
}
</style>
