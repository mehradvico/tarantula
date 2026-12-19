import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeOtpDigits, isCompleteOtpCode, insertOtpDigits, clearOtpDigit } from '../shared/utils/otp.ts'

test('accepts all three digit scripts and preserves leading zeroes', () => {
  assert.equal(normalizeOtpDigits('۰١2 ۳٤۵'), '012345')
  assert.equal(isCompleteOtpCode('012345'), true)
  for (const value of ['', '01234', '0123456', '01 345', 'abcdef']) assert.equal(isCompleteOtpCode(value), false)
})

test('typing advances one box; partial entry and editing keep the original positions', () => {
  assert.deepEqual(insertOtpDigits('', 0, '۰'), { value: '0', focusIndex: 1 })
  assert.deepEqual(insertOtpDigits('012345', 2, '۹'), { value: '019345', focusIndex: 3 })
  assert.equal(clearOtpDigit('012345', 2), '01 345')
  assert.equal(isCompleteOtpCode(clearOtpDigit('012345', 2)), false)
  assert.deepEqual(insertOtpDigits('01 345', 2, '2'), { value: '012345', focusIndex: 3 })
  assert.deepEqual(insertOtpDigits('', 3, '7'), { value: '   7', focusIndex: 4 })
})

test('full paste/autofill replaces the entire code even from a later box', () => {
  assert.deepEqual(insertOtpDigits('999999', 4, 'کد: ۰۱۲۳۴۵'), { value: '012345', focusIndex: 5 })
  assert.deepEqual(insertOtpDigits('01', 2, '٢٣'), { value: '0123', focusIndex: 4 })
  assert.deepEqual(insertOtpDigits('012345', 5, 'x'), { value: '012345', focusIndex: 5 })
})
