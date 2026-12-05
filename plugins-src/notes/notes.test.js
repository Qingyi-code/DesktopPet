import { describe, expect, it } from 'vitest'
import { DEBOUNCE_MS, PLACEHOLDER, shouldRestore, TITLE } from './notes.js'

describe('随手记插件（Vue 版）', () => {
  it('常量与原生版一致', () => {
    expect(PLACEHOLDER).toBe('写点什么')
    expect(DEBOUNCE_MS).toBe(400)
    expect(TITLE).toBe('随手记')
  })

  it('shouldRestore 只在存过非空文本且当前为空时回填', () => {
    expect(shouldRestore('hello', '')).toBe(true)
    expect(shouldRestore('hello', 'draft')).toBe(false)
    expect(shouldRestore('', '')).toBe(false)
    expect(shouldRestore(undefined, '')).toBe(false)
    expect(shouldRestore(null, '')).toBe(false)
    expect(shouldRestore(123, '')).toBe(false)
  })
})
