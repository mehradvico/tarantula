import assert from 'node:assert/strict'
import { test } from 'node:test'
import { eventDisplayName, STANDARD_EVENT_NAMES } from '../shared/presentation/events.ts'

test('SDK and legacy aliases get meaningful titles in both UI languages', () => {
  for (const code of ['view_item_list', '$performance', '$rageclick', 'view_service', '$error', '$campaign', 'booking_started', 'booking_payment_start', 'checkout_outcome_unknown', 'in_app_impression', 'experiment_exposure']) {
    assert.match(eventDisplayName(code, 'fa'), /[\u0600-\u06ff]/u)
    assert.notEqual(eventDisplayName(code, 'en'), code)
    assert.notEqual(eventDisplayName(code, 'en'), 'Custom event')
  }
  assert.equal(eventDisplayName('product_view', 'en'), eventDisplayName('view_item', 'en'))
  assert.equal(eventDisplayName('begin_booking', 'fa'), eventDisplayName('booking_started', 'fa'))
})

test('unknown codes receive a neutral title; configured names remain exact user data', () => {
  assert.equal(eventDisplayName('unregistered.checkout.v3', 'fa'), 'رویداد سفارشی')
  assert.equal(eventDisplayName('unregistered.checkout.v3', 'en'), 'Custom event')
  assert.equal(eventDisplayName('unregistered.checkout.v3', 'en', 'حامی جدید'), 'حامی جدید')
  assert.equal(eventDisplayName('unregistered.checkout.v3', 'fa', 'unregistered.checkout.v3'), 'رویداد سفارشی')
  assert.equal(eventDisplayName('purchase', 'en'), 'Purchase event')
  assert.ok(!STANDARD_EVENT_NAMES.includes('$heartbeat'))
  assert.ok(STANDARD_EVENT_NAMES.includes('view_item_list'))
})
