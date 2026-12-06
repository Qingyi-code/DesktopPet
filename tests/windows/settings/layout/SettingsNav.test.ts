import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingsNav from '../../../../src/windows/settings/layout/SettingsNav.vue'

it('导航渲染 7 个图标按钮且活跃项带 selected', async () => {
  const html = await renderToString(
    createSSRApp({ render: () => h(SettingsNav, { active: 'theme' }) })
  )
  expect(html.match(/<md-icon-button/g)).toHaveLength(7)
  expect(html.match(/ selected/g)).toHaveLength(1)
  expect(html).toContain('data-testid="settings-tab-theme"')
  expect(html).toContain('data-testid="settings-tab-general"')
})

it('每个 tab 有可区分的图标 ligature 与文字标签', async () => {
  const html = await renderToString(
    createSSRApp({ render: () => h(SettingsNav, { active: 'general' }) })
  )
  for (const ligature of ['tune', 'palette', 'pets', 'dashboard', 'psychology', 'extension', 'info']) {
    expect(html).toContain(`>${ligature}<`)
  }
  for (const label of ['通用', '主题', '宠物', '功能面板', '模型', '插件', '关于']) {
    expect(html).toContain(label)
  }
  expect(html).toContain('material-symbols-rounded')
})
