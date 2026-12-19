<template>
  <div class="period" :aria-label="$t(&quot;بازه زمانی&quot;)"><button v-for="days in [7, 30]" :key="days" type="button"
    :class="{ active: modelValue === days }" :aria-pressed="modelValue === days" @click="$emit('update:modelValue', days)">{{ $t('{0} روز', [nf.format(days)]) }}</button></div>
</template>
<script setup lang="ts">
const localeUi = useLocale()

defineProps<{ modelValue: number }>()
defineEmits<{ 'update:modelValue': [value: number] }>()
const nf = localeUi.numberFormatter()
</script>
<style scoped>
.period { display: flex; padding: 3px; border: 1px solid var(--separator-soft); border-radius: 10px; width: fit-content; }
button { border: 0; border-radius: 7px; background: transparent; color: var(--label-2); padding: 7px 11px; font: inherit; font-size: 12px; cursor: pointer; }
button.active { background: var(--tint); color: var(--on-tint); } button:focus-visible { outline: 2px solid var(--tint); outline-offset: 3px; }
</style>
