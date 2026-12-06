import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
// @ts-expect-error type error without @types/node package
import { readFileSync } from 'node:fs'
// @ts-expect-error type error without @types/node package
import { fileURLToPath } from 'node:url'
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

it('每个 tab 用 md-icon ligature 显示官方图标名，无雪碧图残留', async () => {
  const html = await renderToString(
    createSSRApp({ render: () => h(SettingsNav, { active: 'general' }) })
  )
  expect(html.match(/<md-icon/g)).toHaveLength(7)
  for (const ligature of ['tune', 'palette', 'pets', 'dashboard', 'psychology', 'extension', 'info']) {
    expect(html).toContain(`>${ligature}<`)
  }
  expect(html).not.toContain('<symbol')
  expect(html).not.toContain('<use')
  expect(html).not.toContain('slot="icon"')
})

it('Rounded 字体声明与 FILL 选中态、溢出兜底齐全', () => {
  const src = readFileSync(
    fileURLToPath(new URL('../../../../src/windows/settings/layout/SettingsNav.vue', import.meta.url)),
    'utf8'
  )
  expect(src).toContain("--md-icon-font: 'Material Symbols Rounded'")
  expect(src).toMatch(/is-active[\s\S]*font-variation-settings: 'FILL' 1/)
  expect(src).toContain('overflow: hidden')
})
