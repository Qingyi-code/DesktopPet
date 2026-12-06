import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingSection from '../../../../src/windows/settings/layout/SettingSection.vue'

describe('SettingSection', () => {
  it('把标题渲染进 h3', async () => {
    const html = await renderToString(h(SettingSection, { title: '主题库' }, () => '内容'))
    expect(html).toContain('<h3')
    expect(html).toContain('主题库')
  })

  it('渲染默认 slot 内容', async () => {
    const html = await renderToString(h(SettingSection, { title: 't' }, () => '正文'))
    expect(html).toContain('正文')
  })

  it('有 actions slot 时渲染 dp-section-actions', async () => {
    const html = await renderToString(
      h(SettingSection, { title: 't' }, { default: () => '正文', actions: () => '按钮' })
    )
    expect(html).toContain('dp-section-actions')
    expect(html).toContain('按钮')
  })

  it('没有 actions slot 时不渲染空容器', async () => {
    const html = await renderToString(h(SettingSection, { title: 't' }, () => '正文'))
    expect(html).not.toContain('dp-section-actions')
  })
})
