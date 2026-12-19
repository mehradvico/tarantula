<template>
  <div :inert="loginMotion">
    <NuxtLayout><NuxtPage /></NuxtLayout>
  </div>
  <AdminLoginMotion
    :active="loginMotion"
    @done="loginMotion = false"
  />
  <AppConfirmDialog />
</template>
<script setup lang="ts">
const { language, direction, t } = useLocale()
const route = useRoute()
const loginMotion = useState('admin-login-motion', () => false)
const admin = useState<{ name: string; required: boolean } | null>('auth', () => null)
let mounted = false
let initialAdminLoadPending = true

// New document => a new pending entry. Ordinary route changes never replay the intro.
function showInitialAdminMotion() {
  if (!mounted || !initialAdminLoadPending || !admin.value || route.path === '/login') return
  initialAdminLoadPending = false
  loginMotion.value = true
}
// Successful login already requests the same animation; consume the initial-load entry as well.
watch(loginMotion, active => { if (active) initialAdminLoadPending = false })
watch([() => admin.value, () => route.path], showInitialAdminMotion, { flush: 'post' })
onMounted(() => { mounted = true; showInitialAdminMotion() })

useHead(() => ({ htmlAttrs: { lang: language.value, dir: direction.value }, title: t(String(route.meta.title ?? 'تارانتولا')) }))
</script>
