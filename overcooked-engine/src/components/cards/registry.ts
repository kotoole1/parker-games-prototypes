import type { Component } from 'vue'
import OrderCard from './OrderCard.vue'
import EventCard from './EventCard.vue'

export const CARD_COMPONENTS: Record<string, Component> = {
  order: OrderCard,
  event: EventCard,
}
