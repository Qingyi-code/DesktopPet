import { describe, it, expect } from 'vitest'
import { parseRoute, toHash } from './route'

describe('parseRoute', () => {
  it('设置路由', () => {
    expect(parseRoute('#/settings')).toBe('settings')
    expect(parseRoute('#/settings/plugins')).toBe('settings')
  })

  it('未知 hash 回落面板', () => {
    expect(parseRoute('#/')).toBe('panel')
    expect(parseRoute('#/nope')).toBe('panel')
    expect(parseRoute('')).toBe('panel')
    expect(parseRoute('#settings')).toBe('panel')
  })
})

describe('toHash', () => {
  it('与 parseRoute 互逆', () => {
    expect(toHash('settings')).toBe('#/settings')
    expect(toHash('panel')).toBe('#/panel')
    expect(parseRoute(toHash('panel'))).toBe('panel')
    expect(parseRoute(toHash('settings'))).toBe('settings')
  })
})
