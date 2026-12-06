import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingRow from '../../../../src/windows/settings/layout/SettingRow.vue'

describe('SettingRow', () => {
  it('渲染标签与控件', async () => {
    const html = await renderToString(h(SettingRow, { label: '缩放' }, () => h('input')))
    expect(html).toContain('缩放')
    expect(html).toContain('dp-row-label-wrap')
    expect(html).toContain('dp-row-label')
    expect(html).toContain('dp-row-field')
    expect(html).toContain('<input')
  })

  it('有 comment 时在标签下方渲染注释', async () => {
    const html = await renderToString(
      h(SettingRow, { label: '缩放', comment: '0.5× – 2×' }, () => 'x')
    )
    expect(html).toContain('dp-row-comment')
    expect(html.indexOf('dp-row-label')).toBeLessThan(html.indexOf('dp-row-comment'))
    expect(html.indexOf('dp-row-comment')).toBeLessThan(html.indexOf('dp-row-field'))
    expect(html).toContain('0.5× – 2×')
  })

  it('没有 comment 时不渲染空注释元素', async () => {
    const html = await renderToString(h(SettingRow, { label: '缩放' }, () => 'x'))
    expect(html).not.toContain('dp-row-comment')
  })

  it('支持 xs/sm/md/lg 行高档位，默认 md', async () => {
    const md = await renderToString(h(SettingRow, { label: 'x' }, () => 'y'))
    expect(md).toContain('dp-row--md')

    for (const size of ['xs', 'sm', 'lg'] as const) {
      const html = await renderToString(h(SettingRow, { label: 'x', size }, () => 'y'))
      expect(html).toContain(`dp-row--${size}`)
    }
  })
})
