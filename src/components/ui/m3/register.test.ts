import { expect, it } from 'vitest'
import mainSource from '../../../main.ts?raw'
import pluginApiDoc from '../../../../docs/plugin-api.md?raw'
import pluginGuideDoc from '../../../../docs/plugin-guide.md?raw'
import { M3_HOST_ONLY_TAGS, M3_UI_TAGS } from './tags'

it('UI Kit v1 的 15 个标签齐全', () => {
  expect([...M3_UI_TAGS].sort()).toEqual([
    'md-checkbox',
    'md-divider',
    'md-filled-button',
    'md-filter-chip',
    'md-icon-button',
    'md-list',
    'md-list-item',
    'md-outlined-button',
    'md-outlined-select',
    'md-outlined-text-field',
    'md-radio',
    'md-select-option',
    'md-slider',
    'md-switch',
    'md-text-button',
  ])
  expect(M3_HOST_ONLY_TAGS).toEqual(['md-dialog'])
})

it('main.ts 在 createApp 之前引入注册模块', () => {
  const registerAt = mainSource.indexOf("import './components/ui/m3/register'")
  expect(registerAt).toBeGreaterThan(-1)
  expect(registerAt).toBeLessThan(mainSource.indexOf('createApp'))
})

it('文档写明 UI Kit v1 的每个标签与固定要求', () => {
  for (const tag of [...M3_UI_TAGS, ...M3_HOST_ONLY_TAGS]) expect(pluginApiDoc).toContain(tag)
  expect(pluginApiDoc).toContain('Host UI Kit v1')
  expect(pluginApiDoc).toContain('aria-label')
  expect(pluginApiDoc).toContain('menu-positioning="fixed"')
  expect(pluginApiDoc).toContain('禁止')
})

it('插件指南不再出现 dp 颜色示例', () => {
  expect(pluginGuideDoc).not.toContain('--dp-color-')
  expect(pluginGuideDoc).toContain('--md-sys-color-')
})
