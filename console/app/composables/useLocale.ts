import { computed } from 'vue'
import { dateLocale, directionForLocale, normalizeUiLocale, numberLocale, translateMessage, type UiLocale } from '../../shared/i18n/locale.ts'

export function useLocale() {
  const saved = useCookie<string>('tarantula_locale', { default: () => 'fa', path: '/', sameSite: 'lax', maxAge: 31536000 })
  const language = useState<UiLocale>('ui-locale', () => normalizeUiLocale(saved.value))
  const direction = computed(() => directionForLocale(language.value))
  const t = (source: unknown, values?: readonly unknown[] | Record<string, unknown>) => translateMessage(language.value, source, values)
  function setLanguage(value: unknown) {
    language.value = normalizeUiLocale(value)
    saved.value = language.value
  }
  function numberFormatter(options?: Intl.NumberFormatOptions) {
    const formatter = computed(() => new Intl.NumberFormat(numberLocale(language.value), options))
    return { format: (value: number | bigint) => formatter.value.format(value) }
  }
  function dateFormatter(options?: Intl.DateTimeFormatOptions) {
    const formatter = computed(() => new Intl.DateTimeFormat(dateLocale(language.value), { timeZone: 'Asia/Tehran', ...options }))
    return { format: (value: Date | number) => formatter.value.format(value) }
  }
  const formatDate = (value: Date | number, options?: Intl.DateTimeFormatOptions) => dateFormatter(options).format(value)
  return { language, direction, t, setLanguage, numberFormatter, dateFormatter, formatDate }
}
