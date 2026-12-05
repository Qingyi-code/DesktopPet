import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import DpCheck from './DpCheck.vue'

describe('DpCheck', () => {
  it('渲染 input[type=checkbox] 与文字', async () => {
    const html = await renderToString(h(DpCheck, { checked: false }, () => '始终显示在最前'))
    expect(html).toContain('<input')
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('始终显示在最前')
  })

  it('checked=true 时选中态生效', async () => {
    const html = await renderToString(h(DpCheck, { checked: true }, () => 'x'))
    expect(html).toMatch(/class="dp-dot[^"]*"\s+[^>]*checked/)
  })

  it('disabled=true 时禁用态生效', async () => {
    const html = await renderToString(h(DpCheck, { checked: false, disabled: true }, () => 'x'))
    expect(html).toContain('disabled')
  })

  it('input 不被移除（自绘而不是替换元素）', async () => {
    const html = await renderToString(h(DpCheck, { checked: false }, () => 'x'))
    expect(html).toContain('dp-dot')
  })
})
