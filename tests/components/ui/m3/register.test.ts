import { expect, it } from 'vitest'
import mainSource from '../../../../src/main.ts?raw'
import pluginApiDoc from '../../../../docs/plugin-api.md?raw'
import pluginGuideDoc from '../../../../docs/plugin-guide.md?raw'
import { M3_HOST_ONLY_TAGS, M3_UI_TAGS } from '../../../../src/components/ui/m3/tags'

const pluginSources = import.meta.glob('../../../../plugins-src/**/*.{js,vue}', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

it('契约文档声明间距刻度、密度 token 与 Shadow DOM 环境', () => {
  for (const name of [
    '--dp-space-1',
    '--dp-space-2',
    '--dp-space-3',
    '--dp-space-4',
    '--dp-space-5',
    '--dp-space-6',
  ]) {
    expect(pluginApiDoc).toContain(name)
  }
  for (const token of [
    '--md-filled-button-container-height',
    '--md-outlined-button-container-height',
    '--md-text-button-container-height',
    '--md-outlined-text-field-top-space',
    '--md-outlined-text-field-bottom-space',
    '--md-icon-button-state-layer-height',
    '--md-icon-button-state-layer-width',
    '--md-icon-button-icon-size',
    '--md-filter-chip-container-height',
  ]) {
    expect(pluginApiDoc, token).toContain(token)
  }
  expect(pluginApiDoc).toContain('32px')
  expect(pluginApiDoc).toContain('Shadow DOM')
})

it('插件源码禁止自行引入 MWC', () => {
  // 自证 glob 真的抓到了文件（防止路径漂移让扫描空转、测试假绿）
  expect(Object.keys(pluginSources).length).toBeGreaterThan(20)
  expect(Object.keys(pluginSources)).toContain('../../../../plugins-src/stopwatch/index.js')
  for (const [path, source] of Object.entries(pluginSources)) {
    expect(source, path).not.toContain('@material/web')
  }
})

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
