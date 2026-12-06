import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ThemeCard from '../../../src/windows/settings/ThemeCard.vue'

const SWATCHES = {
  light: ['#495d92', '#faf8ff', '#e8e7ef', '#1a1b21', '#ba1a1a'],
  dark: ['#b2c5ff', '#2f3036', '#47454f', '#e3e2e9', '#ffb4ab'],
}

function render(props: { active: boolean }): Promise<string> {
  return renderToString(h(ThemeCard, { themeId: 'default', name: '默认', swatches: SWATCHES, ...props }))
}

describe('ThemeCard', () => {
  it('渲染主题名与 title 提示', async () => {
    const html = await render({ active: false })
    expect(html).toContain('默认')
    expect(html).toContain('title="default"')
  })

  it('色块是 5×2 网格共 10 格', async () => {
    const html = await render({ active: false })
    expect(html).toContain('swatch-grid')
    expect(html.match(/class="swatch"/g)).toHaveLength(10)
  })

  it('激活时带 is-active 与 ✓', async () => {
    const html = await render({ active: true })
    expect(html).toContain('is-active')
    expect(html).toContain('✓')
  })

  it('未激活时不带 is-active', async () => {
    const html = await render({ active: false })
    expect(html).not.toContain('is-active')
  })

  it('脏状态角标已移除：传入旧 dirty prop 也不渲染红点', async () => {
    const legacy = {
      themeId: 'default',
      name: '默认',
      swatches: SWATCHES,
      active: true,
      dirty: true,
    }
    const html = await renderToString(h(ThemeCard, legacy))
    expect(html).not.toContain('dot')
  })
})
