export const ADMIN_OTP_LENGTH = 6

export function normalizeOtpDigits(value: string): string {
  return value.replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632)).replace(/\D/g, '')
}

export function isCompleteOtpCode(value: string): boolean { return /^[0-9]{6}$/.test(value) }

// Spaces preserve an empty box in the middle while the admin corrects a digit.
function digits(value: string) {
  return Array.from({ length: ADMIN_OTP_LENGTH }, (_, index) => /^[0-9]$/.test(value[index] ?? '') ? value[index]! : ' ')
}

export function insertOtpDigits(current: string, index: number, raw: string) {
  const incoming = normalizeOtpDigits(raw)
  if (!incoming) return { value: current, focusIndex: index }
  const start = incoming.length >= ADMIN_OTP_LENGTH ? 0 : index
  const accepted = incoming.slice(0, ADMIN_OTP_LENGTH - start)
  const next = digits(current)
  for (let offset = 0; offset < accepted.length; offset++) next[start + offset] = accepted[offset]!
  return { value: next.join('').trimEnd(), focusIndex: Math.min(start + accepted.length, ADMIN_OTP_LENGTH - 1) }
}

export function clearOtpDigit(current: string, index: number): string {
  const next = digits(current)
  next[index] = ' '
  return next.join('').trimEnd()
}
