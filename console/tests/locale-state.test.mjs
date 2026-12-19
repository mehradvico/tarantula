import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ref } from 'vue'
import { useLocale } from '../app/composables/useLocale.ts'

test('changing language updates existing formatters and translations and survives a fresh page state', () => {
  const cookie = ref('fa')
  let state
  const oldCookie=globalThis.useCookie, oldState=globalThis.useState
  globalThis.useCookie=(name, options)=>{assert.equal(name,'tarantula_locale');assert.equal(options.path,'/');return cookie}
  globalThis.useState=(_key, initial)=>state ??= ref(initial())
  try {
    const ui=useLocale(), nf=ui.numberFormatter(), df=ui.dateFormatter({year:'numeric'})
    assert.equal(ui.direction.value,'rtl');assert.equal(nf.format(1234),'۱٬۲۳۴')
    ui.setLanguage('en')
    assert.equal(ui.direction.value,'ltr');assert.equal(ui.t('تنظیمات'),'Settings')
    assert.equal(nf.format(1234),'1,234')
    assert.equal(df.format(new Date('2026-11-22T12:00:00Z')),'2026')
    assert.equal(cookie.value,'en')
    state=undefined
    const afterReload=useLocale();assert.equal(afterReload.language.value,'en')
    afterReload.setLanguage('fa');assert.equal(afterReload.t('تنظیمات'),'تنظیمات')
  } finally {globalThis.useCookie=oldCookie;globalThis.useState=oldState}
})
