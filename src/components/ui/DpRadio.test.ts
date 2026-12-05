import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import DpRadio from './DpRadio.vue'

describe('DpRadio', () => {
  it('渲染 input[type=radio] 并透传 name/value', async () => {
    const html = await renderToString(
      h(DpRadio, { name: 'color-mode', value: 'dark', checked: false }, () => '深色')
    )
    expect(html).toContain('type="radio"')
    expect(html).toContain('name="color-mode"')
    expect(html).toContain('value="dark"')
    expect(html).toContain('深色')
    expect(html.indexOf('dp-dot-input')).toBeLessThan(html.indexOf('class="dp-dot"'))
  })

  it('checked=true 时 input 带选中态', async () => {
    const html = await renderToString(
      h(DpRadio, { name: 'g', value: 'a', checked: true }, () => 'x')
    )
    expect(html).toMatch(/<input[^>]*checked/)
  })

  it('disabled=true 时禁用态生效', async () => {
    const html = await renderToString(
      h(DpRadio, { name: 'g', value: 'a', checked: false, disabled: true }, () => 'x')
    )
    expect(html).toContain('disabled')
  })
})
