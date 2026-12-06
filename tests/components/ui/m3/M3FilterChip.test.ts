import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import M3FilterChip from '../../../../src/components/ui/m3/M3FilterChip.vue'

it('选中态渲染 selected', async () => {
  const html = await renderToString(h(M3FilterChip, { modelValue: true }, () => '浅色'))
  expect(html).toContain('<md-filter-chip')
  expect(html).toContain('selected')
  expect(html).toContain('浅色')
})
