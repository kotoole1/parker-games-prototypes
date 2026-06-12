<script setup lang="ts">
import { computed } from 'vue'
import { iconUrl } from '../io/loadBundled'

const props = defineProps<{ name: string }>()
const url = computed(() => iconUrl(props.name))
</script>

<template>
  <img v-if="url" class="icon" :src="url" :alt="name" :title="name" />
  <span v-else class="icon-text">{{ name }}</span>
</template>

<style scoped>
.icon {
  width: 1.4rem;
  height: 1.4rem;
  object-fit: contain;
  display: inline-block;
  vertical-align: middle;
}
.icon-text {
  display: inline-flex;
  align-items: center;
  font-weight: 600;
  letter-spacing: 0.04em;
  white-space: nowrap;
  color: var(--fg);
}
</style>
