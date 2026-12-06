import { describe, it, expect } from 'vitest'
import { notifyScheme, readScheme, subscribeScheme } from '../../src/theme/scheme'

describe('scheme', () => {
  it('readScheme 优先读宿主生效的 data-scheme', () => {
    const scope = globalThis as unknown as { document?: unknown }
    scope.document = { documentElement: { dataset: { scheme: 'dark' } } }
    expect(readScheme(() => false)).toBe('dark')
    scope.document = { documentElement: { dataset: {} } }
    expect(readScheme(() => true)).toBe('dark')
    delete scope.document
  })

  it('订阅只收到通知里的 scheme，取消后不再收到', () => {
    const seen: string[] = []
    const off = subscribeScheme((scheme) => seen.push(scheme))
    notifyScheme('dark')
    off()
    notifyScheme('light')
    expect(seen).toEqual(['dark'])
  })
})
