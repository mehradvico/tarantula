export default defineNuxtPlugin(() => {
  const { t } = useLocale()
  return { provide: { t } }
})
