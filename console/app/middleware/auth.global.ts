// Client-side gate (the console is a single-page app). The real protection is on the server: every /api route
// except /api/auth/* answers 401 without a valid session, so this only decides where to send the person.
export default defineNuxtRouteMiddleware(async (to) => {
  const auth = useState<{ name: string; required: boolean } | null>('auth', () => null)
  if (to.path === '/login') return

  if (!auth.value) {
    try {
      const me = await $fetch<{ name: string; required: boolean }>('/api/auth/me')
      auth.value = { name: me.name, required: me.required }
    } catch {
      return navigateTo('/login')
    }
  }
})
