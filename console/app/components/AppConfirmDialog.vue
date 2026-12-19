<template>
  <Teleport to="body">
    <dialog ref="dialog" class="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="app-confirm-title" aria-describedby="app-confirm-description" :dir="direction" @cancel.prevent="settle(false)" @click="onBackdrop">
      <div v-if="state" class="confirm-content">
        <h2 id="app-confirm-title">{{ state.title }}</h2>
        <p id="app-confirm-description">{{ state.message }}</p>
        <div class="confirm-actions">
          <button ref="cancelButton" class="keep-editing" type="button" autofocus @click="settle(false)">{{ state.cancelLabel }}</button>
          <button class="discard" type="button" @click="settle(true)">{{ state.confirmLabel }}</button>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
const { state, settle } = useConfirmDialog()
const { direction } = useLocale()
const dialog = ref<HTMLDialogElement | null>(null), cancelButton = ref<HTMLButtonElement | null>(null)
let previousOverflow: string | undefined
function unlockScroll() {
  if (previousOverflow === undefined) return
  document.documentElement.style.overflow = previousOverflow
  previousOverflow = undefined
}
watch(() => state.value?.id, async id => {
  if (id === undefined) { dialog.value?.close(); unlockScroll(); return }
  await nextTick()
  if (state.value?.id !== id || !dialog.value) return
  if (!dialog.value.open) {
    previousOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    try { dialog.value.showModal() } catch { unlockScroll(); settle(false, id); return }
  }
  cancelButton.value?.focus({ preventScroll: true })
}, { flush: 'post', immediate: true })
function onBackdrop(event: MouseEvent) {
  const element = dialog.value
  if (!element || event.target !== element) return
  const bounds = element.getBoundingClientRect()
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) settle(false)
}
onBeforeUnmount(() => { settle(false); dialog.value?.close(); unlockScroll() })
</script>

<style scoped>
.confirm-dialog { position: fixed; inset: 0; margin: auto; inline-size: min(460px, calc(100vw - 32px)); max-block-size: calc(100dvh - 32px); overflow: auto; padding: 0; border: 1px solid var(--separator); border-radius: var(--r-md); background: var(--surface-1); color: var(--label); font-family: var(--font-ui); }
.confirm-dialog::backdrop { background: rgb(0 0 0 / .72); }
.confirm-content { padding: 24px; }
h2 { margin: 0; font-size: var(--t-title-2); font-weight: 700; line-height: 1.6; }
p { margin-block: 10px 24px; color: var(--label-2); font-size: var(--t-body); line-height: 1.9; overflow-wrap: anywhere; }
.confirm-actions { display: flex; gap: 12px; }
button { flex: 1; min-block-size: 44px; min-inline-size: 0; padding: 10px 14px; border: 1px solid var(--separator); border-radius: var(--r-sm); font: inherit; font-size: var(--t-callout); font-weight: 600; cursor: pointer; }
.keep-editing { background: var(--tint); border-color: var(--tint); color: var(--on-tint); }
.keep-editing:hover { background: var(--tint-press); }
.discard { background: var(--surface-2); color: var(--label); }
.discard:hover { background: var(--surface-3); }
button:focus-visible { outline: 2px solid var(--tint-text); outline-offset: 3px; }
@media (max-width: 420px) { .confirm-content { padding: 20px; } .confirm-actions { flex-direction: column; } }
@media (prefers-contrast: more) { .confirm-dialog { border-color: var(--label-2); } }
</style>
