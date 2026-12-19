import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parse, compileStyle } from '@vue/compiler-sfc'
import postcss from 'postcss'

test('compiled flow-page styles cannot transform the document or English data cells', async () => {
  const filename = new URL('../app/pages/analytics/paths.vue', import.meta.url)
  const { descriptor, errors } = parse(await readFile(filename, 'utf8'))
  assert.deepEqual(errors, [])
  for (const style of descriptor.styles) {
    if (style.src) continue
    const compiled = compileStyle({ source: style.content, filename: filename.pathname, id: 'data-v-flow-regression', scoped: style.scoped })
    assert.deepEqual(compiled.errors, [])
    postcss.parse(compiled.code).walkRules(rule => {
      const changesGeometry = rule.nodes.some(node => node.type === 'decl' && ['transform', 'rotate', 'scale'].includes(node.prop) && node.value !== 'none')
      if (!changesGeometry) return
      for (const selector of rule.selectors) {
        assert.doesNotMatch(selector.trim(), /^(?:html|body|:root|\*|\[dir\s*=\s*["']?ltr["']?\])$/i,
          `Flow page must not transform a global target: ${selector}`)
      }
    })
  }
})
