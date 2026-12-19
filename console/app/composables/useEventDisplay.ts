import { eventDisplayName } from '../../shared/presentation/events'

interface EventDisplayOption { value: string; label?: string; detail?: string; searchText?: string; raw?: boolean }

export function useEventDisplay() {
  const { language } = useLocale()
  const eventName = (value: string, configuredTitle?: string) => eventDisplayName(value, language.value, configuredTitle)
  const eventOptions = (items: readonly (string | EventDisplayOption)[]) => items.map(item => {
    const option: EventDisplayOption = typeof item === 'string' ? { value: item } : item
    return {
      ...option,
      label: eventName(option.value, option.label),
      detail: option.detail ?? option.value,
      searchText: `${option.value} ${option.searchText ?? ''}`,
      raw: true,
    }
  })
  return { eventName, eventOptions }
}
