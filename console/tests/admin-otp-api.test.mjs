import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sendOtp, checkOtp } from '../server/utils/pastilAuth.ts'

test('requests the six-digit admin SMS and verifies it through the existing account API', async () => {
  const originalFetch = globalThis.fetch
  const originalConfig = globalThis.useRuntimeConfig
  const calls = []
  globalThis.useRuntimeConfig = () => ({ pastilApi: 'https://pastil.invalid/' })
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) })
    return new Response(JSON.stringify({ isSuccess: true, code: 0 }), { headers: { 'content-type': 'application/json' } })
  }
  try {
    await sendOtp({}, '09120000000')
    await checkOtp({}, '09120000000', '012345')
    assert.deepEqual(calls, [
      { url: 'https://pastil.invalid/api/Account/otp', body: { mobile: '09120000000', isAdmin: true } },
      { url: 'https://pastil.invalid/api/Account/CheckOtp', body: { mobile: '09120000000', code: '012345' } },
    ])
  } finally {
    globalThis.fetch = originalFetch
    globalThis.useRuntimeConfig = originalConfig
  }
})
