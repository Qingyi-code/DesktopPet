import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
// @ts-expect-error type error without @types/node package
import { readFileSync } from 'node:fs'
// @ts-expect-error type error without @types/node package
import { fileURLToPath } from 'node:url'
import SettingsNav from '../../../../src/windows/settings/layout/SettingsNav.vue'
import { TABS } from '../../../../src/windows/settings/SettingsPage.vue'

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
  expect(html.match(/<md-icon/g)).toHaveLength(TABS.length)
  // id 与 icon 必须在同一按钮内成对出现（防 SettingsPage TABS 数据漂移）
  const buttons = html.split(/(?=<button)/g).filter((s) => s.startsWith('<button'))
  expect(buttons).toHaveLength(TABS.length)
  TABS.forEach((tab, i) => {
    expect(buttons[i]).toContain(`data-testid="settings-tab-${tab.id}"`)
    expect(buttons[i]).toContain(`>${tab.icon}<`)
  })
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
