import { expect, it } from 'vitest'
import mainSource from '../../../main.ts?raw'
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
