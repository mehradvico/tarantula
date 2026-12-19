import { EN_MESSAGES } from './messages.en.ts'
export type UiLocale = 'fa' | 'en'
export const normalizeUiLocale = (value: unknown): UiLocale => value === 'en' ? 'en' : 'fa'
export const directionForLocale = (value: UiLocale) => value === 'en' ? 'ltr' : 'rtl'
export const numberLocale = (value: UiLocale) => value === 'en' ? 'en-US' : 'fa-IR'
export const dateLocale = (value: UiLocale) => value === 'en' ? 'en-US' : 'fa-IR-u-ca-persian'
const normalizeSpace = (value: string) => value.replace(/\s+/g, ' ').trim()
const latinDigits = (value: string) => value.replace(/[۰-۹]/g, d => String(d.charCodeAt(0)-1776)).replace(/[٠-٩]/g, d => String(d.charCodeAt(0)-1632))
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const patterns = Object.entries(EN_MESSAGES).filter(([key]) => /\{\d+\}/.test(key))
  .sort(([a],[b]) => b.replace(/\{\d+\}/g,'').length-a.replace(/\{\d+\}/g,'').length)
  .map(([key, english]) => {
    const indexes: string[] = []
    const parts = normalizeSpace(key).split(/(\{\d+\})/)
    const expression = parts.map(part => /^\{\d+\}$/.test(part) ? (indexes.push(part.slice(1,-1)), '(.*?)') : escape(part)).join('')
    return { pattern: new RegExp('^'+expression+'$'), indexes, english }
  })
export function translateMessage(locale: UiLocale, source: unknown, values?: readonly unknown[] | Record<string, unknown>): string {
  if (source === null || source === undefined) return ''
  const original = String(source)
  const fill = (value: string, args = values) => value.replace(/\{(\w+)\}/g, (token, key: string) => {
    const item = args?.[key as keyof typeof args]
    return item === undefined ? token : String(item)
  })
  if (locale === 'fa') return fill(original)
  const key = normalizeSpace(original)
  const direct = Object.hasOwn(EN_MESSAGES, original) ? EN_MESSAGES[original] : Object.hasOwn(EN_MESSAGES, key) ? EN_MESSAGES[key] : undefined
  if (direct !== undefined) return fill(direct)
  for (const item of patterns) {
    const match = item.pattern.exec(key)
    if (!match) continue
    const args: Record<string,string> = {}
    item.indexes.forEach((index,i) => { args[index] = latinDigits(match[i+1] ?? '') })
    return fill(item.english, args)
  }
  // Source data (Vendor/product names, event identifiers) is never machine-translated.
  return original
}
