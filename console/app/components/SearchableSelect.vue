<template>
  <div ref="root" class="searchable-select">
    <button type="button" class="trigger" role="combobox" aria-haspopup="listbox"
      :aria-label="$t(label)" :title="selected?.detail" :aria-expanded="open" :disabled="disabled"
      @click="toggle" @keydown.down.prevent="openAndMove(1)" @keydown.up.prevent="openAndMove(-1)"
      @keydown.esc="close">
      <span class="selected">{{ selected?.raw ? selected.label : $t(selected?.label ?? placeholder) }}</span>
      <ChevronDown :size="15" aria-hidden="true" :class="{ rotated: open }" />
    </button>

    <div v-if="open" class="panel">
      <div v-if="searchable" class="search-row">
        <Search :size="15" aria-hidden="true" />
        <input ref="searchInput" v-model="search" type="search" autocomplete="off"
          :placeholder="$t(searchPlaceholder)" :aria-label="$t(searchPlaceholder)"
          :aria-controls="listId" :aria-activedescendant="filtered[activeIndex] ? `${listId}-${activeIndex}` : undefined"
          @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)"
          @keydown.enter.prevent="chooseActive" @keydown.esc.prevent="close" />
      </div>
      <div :id="listId" class="options" role="listbox" :aria-label="$t(label)" :style="{ maxHeight }">
        <button v-for="(option, index) in filtered" :id="`${listId}-${index}`" :key="option.value"
          type="button" role="option" class="option" :class="{ active: index === activeIndex, chosen: option.value === modelValue }"
          :aria-selected="option.value === modelValue" :title="option.detail" :data-option-index="index"
          @mouseenter="activeIndex = index" @click="choose(option.value)"
          @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.esc.prevent="close">
          <span class="option-text"><slot name="option" :option="option">{{ option.raw ? option.label : $t(option.label) }}</slot></span>
          <span v-if="option.detail" class="detail tabular">{{ option.raw ? option.detail : $t(option.detail) }}</span>
          <Check v-if="option.value === modelValue" :size="15" class="check" aria-hidden="true" />
        </button>
        <p v-if="!filtered.length" class="empty">{{ $t(emptyText) }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Check, ChevronDown, Search } from 'lucide-vue-next'
const localeUi = useLocale()


export interface SearchableOption {
  value: string
  label: string
  detail?: string
  searchText?: string
  /** Supplied names/cities are data, not interface messages. */
  raw?: boolean
}

const props = withDefaults(defineProps<{
  modelValue: string
  options: SearchableOption[]
  label: string
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  maxHeight?: string
  searchable?: boolean
  disabled?: boolean
}>(), {
  placeholder: 'انتخاب کنید',
  searchPlaceholder: 'جست‌وجو…',
  emptyText: 'موردی پیدا نشد.',
  maxHeight: '280px',
  searchable: true,
  disabled: false,
})
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const root = ref<HTMLElement | null>(null)
const searchInput = ref<HTMLInputElement | null>(null)
const listId = useId()
const open = ref(false)
const search = ref('')
const activeIndex = ref(0)
const selected = computed(() => props.options.find(option => option.value === props.modelValue))
const normalize = (value: string) => value.normalize('NFKC').replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLocaleLowerCase('fa').trim()
const filtered = computed(() => {
  const term = normalize(search.value)
  return term ? props.options.filter(option => normalize(`${localeUi.t(option.label)} ${option.label} ${option.value} ${option.detail ?? ''} ${option.searchText ?? ''}`).includes(term)) : props.options
})

function close() { open.value = false; search.value = '' }
function show() {
  if (props.disabled) return
  open.value = true
  activeIndex.value = Math.max(0, props.options.findIndex(option => option.value === props.modelValue))
  nextTick(() => {
    if (props.searchable) searchInput.value?.focus()
    else root.value?.querySelector<HTMLElement>(`[data-option-index="${activeIndex.value}"]`)?.focus()
  })
}
function toggle() { if (open.value) close(); else show() }
function move(step: number) {
  if (!filtered.value.length) return
  activeIndex.value = (activeIndex.value + step + filtered.value.length) % filtered.value.length
  nextTick(() => {
    const option = root.value?.querySelector<HTMLElement>(`[data-option-index="${activeIndex.value}"]`)
    option?.scrollIntoView({ block: 'nearest' })
    if (!props.searchable) option?.focus()
  })
}
function openAndMove(step: number) { if (!open.value) show(); else move(step) }
function choose(value: string) { emit('update:modelValue', value); close() }
function chooseActive() { const option = filtered.value[activeIndex.value]; if (option) choose(option.value) }
function onPointerDown(event: PointerEvent) { if (root.value && !root.value.contains(event.target as Node)) close() }

watch(search, () => { activeIndex.value = 0 })
watch(() => props.disabled, disabled => { if (disabled) close() })
onMounted(() => document.addEventListener('pointerdown', onPointerDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown))
</script>

<style scoped>
.searchable-select { position: relative; min-width: 164px; }
.trigger { width: 100%; min-height: 38px; display: flex; align-items: center; justify-content: space-between; gap: 12px; border: 1px solid var(--separator-soft); border-radius: 10px; background: var(--surface-1); color: var(--label); padding: 7px 11px; font: inherit; font-size: var(--t-subhead); text-align: start; cursor: pointer; }
.trigger:hover, .trigger[aria-expanded="true"] { border-color: var(--tint); }
.trigger:focus-visible, .option:focus-visible, .search-row:focus-within { outline: 2px solid var(--tint); outline-offset: 2px; }
.trigger:disabled { opacity: 0.55; cursor: default; }
.selected { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rotated { transform: rotate(180deg); }
.panel { position: absolute; z-index: 30; inset-block-start: calc(100% + 7px); inset-inline-end: 0; width: min(300px, calc(100vw - 32px)); padding: 7px; border: 1px solid var(--separator); border-radius: 13px; background: var(--surface-1); box-shadow: var(--glass-shadow); }
.search-row { display: flex; align-items: center; gap: 8px; padding: 0 10px; border: 1px solid var(--separator-soft); border-radius: 8px; color: var(--label-3); background: var(--surface-2); }
.search-row input { min-width: 0; width: 100%; height: 37px; border: 0; outline: 0; background: transparent; color: var(--label); font: inherit; font-size: var(--t-subhead); }
.search-row input::placeholder { color: var(--label-3); }
.options { margin-top: 6px; overflow-y: auto; overscroll-behavior: contain; }
.option { width: 100%; min-height: 38px; display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: 0; border-radius: 7px; background: transparent; color: var(--label); font: inherit; font-size: var(--t-subhead); text-align: start; cursor: pointer; }
.option.active { background: var(--surface-2); }
.option.chosen { color: var(--tint-text); }
.option-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.detail { color: var(--label-3); font-size: var(--t-caption); white-space: nowrap; }
.check { flex: none; }
.empty { margin: 0; padding: 16px 8px; color: var(--label-3); font-size: var(--t-footnote); text-align: center; }
</style>
