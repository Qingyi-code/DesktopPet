import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
// @ts-expect-error type error without @types/node package
import { readFileSync } from 'node:fs'
// @ts-expect-error type error without @types/node package
import { fileURLToPath } from 'node:url'
import SettingsNav from '../../../../src/windows/settings/layout/SettingsNav.vue'

/** 与 SettingsPage.vue 中定义的 TABS 保持一致（§8.6 顺序） */
const TABS = [
  { id: 'general', label: '通用', icon: 'tune' },
  { id: 'theme', label: '主题', icon: 'palette' },
  { id: 'pet', label: '宠物', icon: 'pets' },
  { id: 'panel', label: '功能面板', icon: 'dashboard' },
  { id: 'llm', label: '模型', icon: 'psychology' },
  { id: 'plugins', label: '插件', icon: 'extension' },
  { id: 'about', label: '关于', icon: 'info' },
] as const

const render = (props: { active?: string; tabs?: ReadonlyArray<{ id: string; label: string; icon: string }> }) =>
  renderToString(createSSRApp({ render: () => h(SettingsNav, props as never) }))

it('按 tabs prop 渲染 7 个自绘图标按钮，活跃项带 is-active，testid 齐全', async () => {
  const html = await render({ active: 'theme', tabs: TABS })
  expect(html.match(/<button/g)).toHaveLength(7)
  expect(html.match(/is-active/g)).toHaveLength(1)
  expect(html.match(/<md-icon/g)).toHaveLength(7)
  expect(html).toContain('data-testid="settings-tab-theme"')
  expect(html).toContain('data-testid="settings-tab-general"')
  expect(html).not.toContain('md-icon-button')
  expect(html).not.toContain('md-text-button')
})

it('每个 tab 用 md-icon ligature 显示官方图标名，无雪碧图残留', async () => {
  const html = await render({ active: 'general', tabs: TABS })
  expect(html.match(/<md-icon/g)).toHaveLength(7)
  for (const tab of TABS) {
    expect(html).toContain(`>${tab.icon}<`)
  }
  expect(html).not.toContain('<symbol')
  expect(html).not.toContain('<use')
  expect(html).not.toContain('slot="icon"')
})

it('tabs 为空时不渲染按钮也不报错', async () => {
  const html = await render({ active: 'general', tabs: [] })
  expect(html.match(/<button/g)).toBeNull()
})

it('active 不在 tabs 中时不渲染任何 is-active 项', async () => {
  const html = await render({ active: 'nonexistent', tabs: TABS })
  expect(html.match(/is-active/g)).toBeNull()
})

it('Rounded 字体声明保留', () => {
  const src = readFileSync(
    fileURLToPath(new URL('../../../../src/windows/settings/layout/SettingsNav.vue', import.meta.url)),
    'utf8'
  )
  expect(src).toContain("--md-icon-font: 'Material Symbols Rounded'")
})
