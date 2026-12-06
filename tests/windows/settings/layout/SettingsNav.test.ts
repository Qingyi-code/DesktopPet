import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingsNav from '../../../../src/windows/settings/layout/SettingsNav.vue'

it('导航渲染 1 个选中按钮 + 6 个文字按钮，testid 齐全', async () => {
  const html = await renderToString(
    createSSRApp({ render: () => h(SettingsNav, { active: 'theme' }) })
  )
  expect(html.match(/<md-filled-tonal-button/g)).toHaveLength(1)
  expect(html.match(/<md-text-button/g)).toHaveLength(6)
  expect(html.match(/<md-icon-button/g)).toBeNull()
  expect(html).toContain('data-testid="settings-tab-theme"')
  expect(html).toContain('data-testid="settings-tab-general"')
})

it('每个 tab 图标走 slot="icon" 的 ligature span，标签文字齐全', async () => {
  const html = await renderToString(
    createSSRApp({ render: () => h(SettingsNav, { active: 'general' }) })
  )
  for (const ligature of ['tune', 'palette', 'pets', 'dashboard', 'psychology', 'extension', 'info']) {
    expect(html).toContain(`>${ligature}<`)
  }
  expect(html.match(/slot="icon"/g)).toHaveLength(7)
  for (const label of ['通用', '主题', '宠物', '功能面板', '模型', '插件', '关于']) {
    expect(html).toContain(label)
  }
  expect(html).toContain('material-symbols-rounded')
})
