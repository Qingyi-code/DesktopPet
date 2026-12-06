import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import M3Switch from '../../../../src/components/ui/m3/M3Switch.vue'

it('渲染 md-switch，带 selected 与 aria-label', async () => {
  const html = await renderToString(h(M3Switch, { modelValue: true, ariaLabel: '置顶' }))
  expect(html).toContain('<md-switch')
  expect(html).toContain('aria-label="置顶"')
  expect(html).toContain('selected')
})
