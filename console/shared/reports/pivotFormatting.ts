export type PivotFormatRule = { mode: 'sign' } | { mode: 'thresholds'; lower: number; upper: number; direction: 'higher' | 'lower' }
export interface PivotFormatDraft { mode: 'off' | 'sign' | 'thresholds'; lower: string; upper: string; direction: 'higher' | 'lower' }
export interface PivotCellFormat { tone: 'positive' | 'negative' | 'neutral' | 'unknown'; label: string }
const bound = Number.MAX_SAFE_INTEGER
function threshold(raw: unknown): number {
  if (typeof raw !== 'string' || raw.length > 40) throw Error('pivot_format_number')
  const normalized = raw.trim().replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660)).replace(/٫/g, '.').replace(/−/g, '-')
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) throw Error('pivot_format_number')
  const value = Number(normalized)
  if (!Number.isFinite(value) || Math.abs(value) > bound) throw Error('pivot_format_number')
  return value
}
/** Explicitly opt in. Thresholds use the raw numeric measure, never a display-rounded value or a sum of ratios. */
export function parsePivotFormatRule(raw: PivotFormatDraft): PivotFormatRule | null {
  if (!raw || typeof raw !== 'object') throw Error('pivot_format_invalid')
  if (raw.mode === 'off') return null
  if (raw.mode === 'sign') return { mode: 'sign' }
  if (raw.mode !== 'thresholds' || !['higher', 'lower'].includes(raw.direction)) throw Error('pivot_format_invalid')
  const lower = threshold(raw.lower), upper = threshold(raw.upper)
  if (lower > upper) throw Error('pivot_format_range')
  return { mode: 'thresholds', lower, upper, direction: raw.direction }
}
/** Missing, partial, non-finite or unsafe values never receive positive/negative semantics. */
export function pivotCellFormat(value: number | null | undefined, rule: PivotFormatRule | undefined, truncated = false): PivotCellFormat {
  if (truncated || value == null || !Number.isFinite(value) || Math.abs(value) > bound) return { tone: 'unknown', label: '' }
  if (!rule) return { tone: 'neutral', label: '' }
  if (rule.mode === 'sign') return value > 0 ? { tone: 'positive', label: 'مثبت' } : value < 0 ? { tone: 'negative', label: 'منفی' } : { tone: 'neutral', label: 'صفر' }
  if (!Number.isFinite(rule.lower) || !Number.isFinite(rule.upper) || Math.abs(rule.lower) > bound || Math.abs(rule.upper) > bound || rule.lower > rule.upper || !['higher', 'lower'].includes(rule.direction)) return { tone: 'unknown', label: '' }
  if (value < rule.lower) return { tone: rule.direction === 'lower' ? 'positive' : 'negative', label: 'کمتر از حد پایین' }
  if (value > rule.upper) return { tone: rule.direction === 'higher' ? 'positive' : 'negative', label: 'بیشتر از حد بالا' }
  return { tone: 'neutral', label: 'در محدوده' }
}
