export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return
  const session = useState<{ mode: 'demo' | 'pastil'; admin: { name: string } | null } | null>('console-admin-session', () => null)
  try {
    session.value = await $fetch<{ mode: 'demo' | 'pastil'; admin: { name: string } | null }>('/api/auth/session')
  } catch {
    session.value = null
  }
  if (session.value?.mode === 'demo' || session.value?.admin) {
    if (to.path === '/login') return navigateTo('/', { replace: true })
  } else if (to.path !== '/login') {
    return navigateTo({ path: '/login', query: { next: to.fullPath } }, { replace: true })
  }
})
