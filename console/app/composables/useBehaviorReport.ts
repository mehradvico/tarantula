export function useBehaviorReport<T>(kind: 'funnel' | 'paths' | 'retention' | 'audience') {
  const report = shallowRef<T | null>(null)
  const loading = ref(false), error = ref('')
  let request = 0
  let controller: AbortController | undefined
  function clear() {
    request++; controller?.abort(); loading.value = false; report.value = null; error.value = ''
  }
  async function load(input: Record<string, unknown>) {
    clear()
    const id = request
    controller = new AbortController()
    loading.value = true
    try {
      const data = await $fetch<Record<string, unknown>>('/api/analytics/behavior', {
        method: 'POST', body: { ...input, kind }, signal: controller.signal,
      })
      if (id === request) report.value = data[kind] as T
    } catch (reason) {
      if (id !== request) return
      const err = reason as { statusCode?: number; data?: { statusMessage?: string } }
      if (err.statusCode === 401) { await navigateTo('/login'); return }
      error.value = err.data?.statusMessage === 'analytics_api_not_loaded'
        ? 'برای نمایش این گزارش، نسخهٔ تازهٔ API تارانتولا باید منتشر شود.'
        : err.statusCode === 400 ? 'تنظیمات گزارش معتبر نیست. رویدادها و بازه را بررسی کنید.'
          : 'گزارش در دسترس نیست. دوباره تلاش کنید؛ خطای اتصال یا محدودیت پردازش به معنی صفر بودن آمار نیست.'
    } finally { if (id === request) loading.value = false }
  }
  onBeforeUnmount(clear)
  return { report, loading, error, load, clear }
}
