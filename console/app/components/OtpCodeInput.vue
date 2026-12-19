<template>
  <div class="otp-digits" dir="ltr" role="group" :aria-label="$t(&quot;کد تأیید ۶ رقمی ادمین&quot;)">
    <input
      v-for="index in ADMIN_OTP_LENGTH" :key="index"
      :ref="element => setInput(element, index - 1)"
      :value="digit(index - 1)" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6"
      :autocomplete="index === 1 ? 'one-time-code' : 'off'"
      :aria-label="$t(`رقم ${index} از ۶`)" :aria-invalid="invalid || undefined" :disabled="disabled"
      @focus="selectDigit" @input="onInput(index - 1, $event)"
      @paste.prevent="onPaste(index - 1, $event)" @keydown="onKeydown(index - 1, $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted } from 'vue'
import { ADMIN_OTP_LENGTH, clearOtpDigit, insertOtpDigits, normalizeOtpDigits } from '../../shared/utils/otp'

const props = withDefaults(defineProps<{ modelValue: string; disabled?: boolean; invalid?: boolean }>(), { disabled: false, invalid: false })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const inputs: (HTMLInputElement | null)[] = []
const digit = (index: number) => /^[0-9]$/.test(props.modelValue[index] ?? '') ? props.modelValue[index]! : ''
function setInput(element: unknown, index: number) {
  inputs[index] = typeof HTMLInputElement !== 'undefined' && element instanceof HTMLInputElement ? element : null
}
function selectDigit(event: FocusEvent) { (event.target as HTMLInputElement).select() }
async function apply(index: number, raw: string) {
  const next = insertOtpDigits(props.modelValue, index, raw)
  emit('update:modelValue', next.value)
  await nextTick()
  inputs[next.focusIndex]?.focus()
}
function onInput(index: number, event: Event) {
  const input = event.target as HTMLInputElement
  const value = normalizeOtpDigits(input.value)
  if (value) void apply(index, value.length >= ADMIN_OTP_LENGTH ? value : value.slice(-1))
  else if (!input.value) emit('update:modelValue', clearOtpDigit(props.modelValue, index))
  // Restore the displayed value when a non-digit was rejected; Vue's model may not have changed.
  input.value = digit(index)
}
function onPaste(index: number, event: ClipboardEvent) { void apply(index, event.clipboardData?.getData('text') ?? '') }
function onKeydown(index: number, event: KeyboardEvent) {
  if (props.disabled) return
  let focus = index
  if (event.key === 'Backspace') {
    focus = digit(index) ? index : Math.max(0, index - 1)
    emit('update:modelValue', clearOtpDigit(props.modelValue, focus))
  } else if (event.key === 'Delete') emit('update:modelValue', clearOtpDigit(props.modelValue, index))
  else if (event.key === 'ArrowLeft') focus = Math.max(0, index - 1)
  else if (event.key === 'ArrowRight') focus = Math.min(ADMIN_OTP_LENGTH - 1, index + 1)
  else if (event.key === 'Home') focus = 0
  else if (event.key === 'End') focus = ADMIN_OTP_LENGTH - 1
  else return
  event.preventDefault()
  inputs[focus]?.focus()
}
onMounted(() => inputs[0]?.focus())
</script>

<style scoped>
.otp-digits { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; }
input { inline-size: 100%; min-inline-size: 0; block-size: 48px; padding: 0; border: 1px solid var(--separator); border-radius: var(--r-sm); background: var(--surface-2); color: var(--label); font-family: var(--font-ui); font-size: 1rem; font-weight: 500; font-variant-numeric: tabular-nums; text-align: center; caret-color: var(--tint); outline: none; }
input:hover:not(:disabled) { border-color: var(--label-3); }
input:focus-visible { border-color: var(--tint); outline: 2px solid var(--tint); outline-offset: 2px; }
input[aria-invalid="true"] { border-color: var(--bad); }
input:disabled { opacity: 0.55; }
input::selection { background: var(--tint); color: var(--on-tint); }
@media (max-width: 420px) { .otp-digits { gap: 6px; } }
@media (max-width: 360px) { .otp-digits { gap: 4px; } }
</style>
