import { STANDARD_EVENT_NAMES } from '../../shared/presentation/events'

export function useEventOptions(days: Ref<number>) {
  const { eventOptions } = useEventDisplay()
  const names = ref<string[]>([])
  let request = 0
  async function load() {
    const id = ++request
    try {
      const data = await $fetch<{ eventTypes: { name: string }[] }>('/api/analytics/events', { query: { days: days.value } })
      if (id === request) names.value = data.eventTypes.map(row => row.name)
    } catch { /* Standard event names remain selectable even before the first event arrives. */ }
  }
  const options = computed(() => eventOptions([...new Set([...STANDARD_EVENT_NAMES, ...names.value])]
    .filter(name => name !== '$heartbeat')))
  onMounted(load); watch(days, load); onBeforeUnmount(() => { request++ })
  return { options }
}
