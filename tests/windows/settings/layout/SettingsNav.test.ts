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

// md-icon-button 无 toggle 时 .selected class 永不出现，
// --md-icon-button-selected-icon-color 是死代码；选中图标色必须走
// 无条件消费的 --md-icon-button-icon-color（源码守门，同 spacing.test.ts 模式）
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

it('选中态图标颜色用 md-icon-button-icon-color 而非死代码 token', () => {
  const src = readFileSync(
    fileURLToPath(new URL('../../../../src/windows/settings/layout/SettingsNav.vue', import.meta.url)),
    'utf8'
  )
  expect(src).toContain('--md-icon-button-icon-color: var(--md-sys-color-on-secondary-container')
  expect(src).not.toContain('--md-icon-button-selected-icon-color')
})
