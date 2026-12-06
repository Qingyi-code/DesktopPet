import { expect, it } from 'vitest'
import { colorVarName } from '../../src/lib/card-context'

it('简写解析到 m3 角色，全名原样返回', () => {
  expect(colorVarName('primary')).toBe('--md-sys-color-primary')
  expect(colorVarName('--md-sys-color-surface')).toBe('--md-sys-color-surface')
  expect(colorVarName('--dp-color-primary')).toBe('--dp-color-primary')
})
