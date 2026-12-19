import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeUiLocale, directionForLocale, translateMessage, numberLocale, dateLocale } from '../shared/i18n/locale.ts'

test('only supported locales select a direction; unknown preferences fall back to Persian', () => {
  assert.equal(normalizeUiLocale('en'), 'en')
  for (const value of [undefined, null, 'xx', 'en<script>']) assert.equal(normalizeUiLocale(value), 'fa')
  assert.equal(directionForLocale('fa'), 'rtl')
  assert.equal(directionForLocale('en'), 'ltr')
})
test('all phase-two navigation labels have an English translation', () => {
  for (const [fa,en] of Object.entries({ 'تنظیمات':'Settings', 'نمای کلی':'Overview', 'قیف رفتار':'Behavior funnel', 'مسیر صفحه‌ها':'Page paths', 'گروه ورود و بازگشت':'Cohorts and retention', 'گروه‌های رفتاری':'Audiences', 'سنجش نمایندگی':'Vendor performance', 'بازدید و لینک نمایندگی':'Vendor traffic and links' })) {
    assert.equal(translateMessage('en', fa), en)
    assert.equal(translateMessage('fa', fa), fa)
  }
})
test('dynamic UI phrases translate while raw product names and event identifiers retain their data', () => {
  assert.equal(translateMessage('en', '۳۰ روز'), '30 days')
  assert.equal(translateMessage('en', 'روز {0}', ['7']), 'Day 7')
  assert.equal(translateMessage('fa', 'روز {0}', ['۷']), 'روز ۷')
  assert.equal(translateMessage('en', 'محصول: Pigment Active Carrot'), 'محصول: Pigment Active Carrot')
  assert.equal(translateMessage('en', '$pageview'), '$pageview')
  assert.equal(translateMessage('en', 0), '0')
  assert.equal(translateMessage('en', null), '')
})
test('numbers and calendars follow the locale rather than the browser language', () => {
  assert.equal(new Intl.NumberFormat(numberLocale('en')).format(1234), '1,234')
  assert.equal(new Intl.NumberFormat(numberLocale('fa')).format(1234), '۱٬۲۳۴')
  assert.ok(new Intl.DateTimeFormat(dateLocale('en'), {year:'numeric', timeZone:'Asia/Tehran'}).format(new Date('2026-11-22T12:00:00Z')).includes('2026'))
  assert.ok(new Intl.DateTimeFormat(dateLocale('fa'), {year:'numeric', timeZone:'Asia/Tehran'}).format(new Date('2026-11-22T12:00:00Z')).includes('۱۴۰۵'))
})

test('data identifiers cannot resolve inherited dictionary properties', () => {
  for (const value of ['constructor','toString','__proto__']) assert.equal(translateMessage('en',value),value)
})
