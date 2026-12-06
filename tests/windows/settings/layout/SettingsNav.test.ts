import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingsNav from '../../../../src/windows/settings/layout/SettingsNav.vue'

it('导航渲染 7 个自绘图标按钮，活跃项带 is-active，testid 齐全', async () => {
  const html = await renderToString(
    createSSRApp({ render: () => h(SettingsNav, { active: 'theme' }) })
  )
  expect(html.match(/<button/g)).toHaveLength(7)
  expect(html.match(/is-active/g)).toHaveLength(1)
  expect(html.match(/<md-icon/g)).toHaveLength(7)
  expect(html).toContain('data-testid="settings-tab-theme"')
  expect(html).toContain('data-testid="settings-tab-general"')
  expect(html).not.toContain('md-icon-button')
  expect(html).not.toContain('md-text-button')
})

it('每个 tab 引用自绘雪碧图 symbol，标签文字齐全', async () => {
  const html = await renderToString(
    createSSRApp({ render: () => h(SettingsNav, { active: 'general' }) })
  )
  for (const icon of ['tune', 'palette', 'pets', 'dashboard', 'psychology', 'extension', 'info']) {
    expect(html).toContain(`href="#icon-${icon}"`)
    expect(html).toContain(`<symbol id="icon-${icon}"`)
  }
  for (const label of ['通用', '主题', '宠物', '功能面板', '模型', '插件', '关于']) {
    expect(html).toContain(label)
  }
  expect(html).not.toContain('material-symbols-rounded')
})
