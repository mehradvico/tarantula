import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'
import { parse, compileScript } from '@vue/compiler-sfc'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { translateMessage } from '../shared/i18n/locale.ts'
function localizedApp(component, props) { const app = createSSRApp(component, props); app.config.globalProperties.$t = value => translateMessage('fa', value); return app }

const file = new URL('../app/components/OtpCodeInput.vue', import.meta.url)
const { descriptor, errors } = parse(readFileSync(file, 'utf8'), { filename: file.pathname })
assert.deepEqual(errors, [])
let compiled = compileScript(descriptor, { id: 'otp-test', inlineTemplate: true, templateOptions: { ssr: true } }).content
for (const name of ['vue', 'vue/server-renderer']) {
  compiled = compiled.replaceAll(`from "${name}"`, `from ${JSON.stringify(import.meta.resolve(name))}`)
    .replaceAll(`from '${name}'`, `from ${JSON.stringify(import.meta.resolve(name))}`)
}
compiled = compiled.replace("'../../shared/utils/otp'", JSON.stringify(new URL('../shared/utils/otp.ts', import.meta.url).href))
const { default: OtpCodeInput } = await import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(compiled)).toString('base64'))

test('renders six accessible LTR boxes with individual values and mobile autofill', async () => {
  const html = await renderToString(localizedApp(OtpCodeInput, { modelValue: '01 345' }))
  assert.equal((html.match(/<input\b/g) ?? []).length, 6)
  assert.equal((html.match(/aria-label="رقم /g) ?? []).length, 6)
  assert.equal((html.match(/autocomplete="one-time-code"/g) ?? []).length, 1)
  assert.ok(html.includes('dir="ltr"'))
  assert.ok(html.includes('value="0"'))
  assert.ok(html.includes('value=""'))
})

test('disables all six inputs while signing in and exposes validation errors', async () => {
  const html = await renderToString(localizedApp(OtpCodeInput, { modelValue: '012345', disabled: true, invalid: true }))
  assert.equal((html.match(/ disabled/g) ?? []).length, 6)
  assert.equal((html.match(/aria-invalid="true"/g) ?? []).length, 6)
})

test('the login page compiles with the new code step', () => {
  const login = new URL('../app/pages/login.vue', import.meta.url)
  const parsed = parse(readFileSync(login, 'utf8'), { filename: login.pathname })
  assert.deepEqual(parsed.errors, [])
  assert.doesNotThrow(() => compileScript(parsed.descriptor, { id: 'login-test', inlineTemplate: true }))
})
