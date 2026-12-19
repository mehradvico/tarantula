import { computed, onScopeDispose, ref, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { businessNameKey, parseBusinessNameReference, parseBusinessNamesReport, type BusinessNameReference, type BusinessNameEntry } from '../../shared/business/names.ts'

/** Resolve current visible business references. Names stay in component memory, never shared/persisted across sessions. */
export function useBusinessNames(references: MaybeRefOrGetter<readonly BusinessNameReference[]>) {
  const { language } = useLocale()
  const entries = shallowRef(new Map<string, BusinessNameEntry>()), loading = ref(false)
  let generation = 0, controller: AbortController | undefined
  const normalized = computed(() => {
    const unique = new Map<string, BusinessNameReference>()
    for (const input of toValue(references)) {
      try { const reference = parseBusinessNameReference(input); unique.set(businessNameKey(reference), reference) }
      catch { /* Unsupported references keep the explicit unavailable label; never infer a name from an ID. */ }
    }
    return [...unique.values()]
  })
  async function refresh() {
    const current = ++generation, wanted = normalized.value
    controller?.abort(); controller = new AbortController()
    const signal = controller.signal
    entries.value = new Map(); loading.value = wanted.length > 0
    try {
      for (let offset = 0; offset < wanted.length; offset += 250) {
        const chunk = wanted.slice(offset, offset + 250)
        let resolved: BusinessNameEntry[]
        try {
          const raw = await $fetch<unknown>('/api/business/names', {method: 'POST', body: {references: chunk}, signal, timeout: 35000})
          resolved = parseBusinessNamesReport(raw, chunk).entries
        } catch {
          if (signal.aborted) return
          resolved = chunk.map(reference => ({...reference, name: null, status: 'unavailable'}))
        }
        if (current !== generation || signal.aborted) return
        const next = new Map(entries.value)
        for (const entry of resolved) next.set(businessNameKey(entry), entry)
        entries.value = next
      }
    } finally { if (current === generation) loading.value = false }
  }
  const signature = computed(() => JSON.stringify(normalized.value.map(businessNameKey)))
  // Do not serialize owner-only display names into SSR payloads or issue requests during server rendering.
  if (import.meta.client) watch(signature, () => { void refresh() }, {immediate: true})
  onScopeDispose(() => { ++generation; controller?.abort(); entries.value = new Map() })
  function status(reference: BusinessNameReference): BusinessNameEntry['status'] | 'loading' {
    return entries.value.get(businessNameKey(reference))?.status ?? (loading.value ? 'loading' : 'unavailable')
  }
  function name(reference: BusinessNameReference): string {
    return entries.value.get(businessNameKey(reference))?.name ?? (language.value === 'en' ? 'Name unavailable' : 'نام در دسترس نیست')
  }
  function secondaryId(reference: BusinessNameReference): string {
    return (language.value === 'en' ? 'ID: ' : 'شناسه: ') + reference.id
  }
  return {name, status, secondaryId, loading, refresh}
}
