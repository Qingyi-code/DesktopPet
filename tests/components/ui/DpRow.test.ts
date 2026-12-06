import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import DpRow from '../../../src/components/ui/DpRow.vue'

describe('DpRow', () => {
  it('渲染标签与控件', async () => {
    const html = await renderToString(h(DpRow, { label: '缩放' }, () => h('input')))
    expect(html).toContain('缩放')
    expect(html).toContain('dp-row-label')
    expect(html).toContain('dp-row-field')
    expect(html).toContain('<input')
  })

  it('有 hint slot 时用 dp-hint 包裹', async () => {
    const html = await renderToString(
      h(DpRow, { label: '缩放' }, { default: () => 'x', hint: () => '0.5× – 2×' })
    )
    expect(html).toContain('dp-hint')
    expect(html).toContain('0.5× – 2×')
  })

  it('没有 hint slot 时不渲染空 hint 元素', async () => {
    const html = await renderToString(h(DpRow, { label: '缩放' }, () => 'x'))
    expect(html).not.toContain('dp-hint')
  })
})
