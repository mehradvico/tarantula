interface ConfirmOptions {
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
}
interface ConfirmRequest extends ConfirmOptions { id: number }
interface PendingConfirm { id: number; resolve: (accepted: boolean) => void }
interface ConfirmController { nextId: number; pending?: PendingConfirm }
const controllers = new WeakMap<object, ConfirmController>()

/** Keep callbacks outside Nuxt state and scope each pending confirmation to its requesting view. */
export function useConfirmDialog() {
  const app = useNuxtApp()
  const state = useState<ConfirmRequest | null>('app-confirm-dialog', () => null)
  let controller = controllers.get(app)
  if (!controller) { controller = { nextId: 0 }; controllers.set(app, controller) }
  const current = controller, owned = new Set<number>()
  function settle(accepted: boolean, id = state.value?.id) {
    if (id === undefined || current.pending?.id !== id) return
    const pending = current.pending
    current.pending = undefined
    if (state.value?.id === id) state.value = null
    pending.resolve(accepted)
  }
  function confirm(options: ConfirmOptions): Promise<boolean> {
    // A second action cannot reuse consent given to an already open confirmation.
    if (current.pending) return Promise.resolve(false)
    const id = ++current.nextId
    owned.add(id)
    return new Promise<boolean>(resolve => {
      current.pending = { id, resolve }
      state.value = { ...options, id }
    }).finally(() => owned.delete(id))
  }
  onScopeDispose(() => { for (const id of owned) settle(false, id) })
  return { state: readonly(state), confirm, settle }
}

export function useDiscardChanges() {
  const { language } = useLocale(), { confirm } = useConfirmDialog()
  return (action: 'leave' | 'continue' = 'continue') => {
    const fa = language.value === 'fa'
    return confirm({
      title: fa ? 'تغییرات ذخیره‌نشده' : 'Unsaved changes',
      message: fa ? 'تغییرات شما هنوز ذخیره نشده‌اند. اگر ادامه دهید، این تغییرات از دست می‌روند.' : 'Your changes have not been saved. Continuing will discard them.',
      confirmLabel: fa ? action === 'leave' ? 'خروج بدون ذخیره' : 'ادامه بدون ذخیره' : action === 'leave' ? 'Leave without saving' : 'Discard and continue',
      cancelLabel: fa ? 'ماندن در صفحه' : 'Keep editing',
    })
  }
}
