import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import DpCheck from './DpCheck.vue'

describe('DpCheck', () => {
  it('渲染透明 input 与自绘圆点，文字在后', async () => {
    const html = await renderToString(h(DpCheck, { checked: false }, () => '始终显示在最前'))
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('dp-dot-input')
    expect(html).toContain('dp-dot"')
    expect(html).toContain('始终显示在最前')
    // input 在圆点之前，兄弟选择器才能联动
    expect(html.indexOf('dp-dot-input')).toBeLessThan(html.indexOf('class="dp-dot"'))
  })

  it('checked=true 时 input 带选中态', async () => {
    const html = await renderToString(h(DpCheck, { checked: true }, () => 'x'))
    expect(html).toMatch(/<input[^>]*checked/)
  })

  it('disabled=true 时禁用态生效', async () => {
    const html = await renderToString(h(DpCheck, { checked: false, disabled: true }, () => 'x'))
    expect(html).toContain('disabled')
  })
})
