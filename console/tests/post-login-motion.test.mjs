import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { parse } from '@vue/compiler-sfc'
import { isCompleteOtpCode } from '../shared/utils/otp.ts'

const login = readFileSync(new URL('../app/pages/login.vue', import.meta.url), 'utf8')
const setup = parse(login).descriptor.scriptSetup.content.replace(/^import .*$/gm, '')

function loginPage(reply) {
  const states = new Map()
  const navigations = []
  const requests = []
  const ref = value => ({ value })
  const useState = (name, initial) => {
    if (!states.has(name)) states.set(name, ref(initial()))
    return states.get(name)
  }
  const form = runInNewContext(stripTypeScriptTypes(setup) + '\n;({ login, afterPassword, start, twoFactor, code, step })', {
    ref, useState, isCompleteOtpCode, useLocale: () => ({ numberFormatter: () => new Intl.NumberFormat('fa-IR') }),
    definePageMeta() {}, onBeforeUnmount() {}, clearInterval() {}, setInterval() {},
    $fetch: async path => { requests.push(path); return reply(path) },
    navigateTo: async path => { navigations.push({ path, motion: states.get('admin-login-motion')?.value }) },
  })
  return { form, navigations, requests, playing: () => states.get('admin-login-motion')?.value === true }
}

test('a successful password login starts the motion before navigating to the console', async () => {
  const page = loginPage(() => ({ ok: true }))
  assert.equal(page.playing(), false)
  await page.form.afterPassword()
  assert.deepEqual(page.navigations, [{ path: '/', motion: true }])
})

test('two-factor login waits for successful verification', async () => {
  const page = loginPage(path => path.endsWith('/start') ? { ok: true, twoFactor: true } : { ok: true })
  await page.form.start()
  await page.form.afterPassword()
  assert.equal(page.form.step.value, 'code')
  assert.equal(page.playing(), false)
  page.form.code.value = '12'
  await page.form.login()
  assert.equal(page.playing(), false)
  page.form.code.value = '012345'
  await page.form.login()
  assert.deepEqual(page.requests, ['/api/auth/start', '/api/auth/code', '/api/auth/login'])
  assert.deepEqual(page.navigations, [{ path: '/', motion: true }])
})

test('rejected credentials and transport errors leave the login form available', async () => {
  for (const reply of [() => ({ ok: false }), () => { throw new Error('offline') }]) {
    const page = loginPage(reply)
    await page.form.login()
    assert.equal(page.playing(), false)
    assert.deepEqual(page.navigations, [])
  }
})
