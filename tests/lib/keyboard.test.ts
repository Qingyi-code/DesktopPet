import { describe, it, expect } from 'vitest'
import { shouldIgnoreKeyTarget } from '../../src/lib/keyboard'

describe('shouldIgnoreKeyTarget', () => {
  it('输入框里的按键不该被全局快捷键接管', () => {
    expect(shouldIgnoreKeyTarget({ tagName: 'INPUT' })).toBe(true)
    expect(shouldIgnoreKeyTarget({ tagName: 'TEXTAREA' })).toBe(true)
    expect(shouldIgnoreKeyTarget({ tagName: 'SELECT' })).toBe(true)
  })

  it('contenteditable 也算输入区域', () => {
    expect(shouldIgnoreKeyTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true)
  })

  it('普通元素与空目标不拦', () => {
    expect(shouldIgnoreKeyTarget({ tagName: 'DIV' })).toBe(false)
    expect(shouldIgnoreKeyTarget(null)).toBe(false)
    expect(shouldIgnoreKeyTarget(undefined)).toBe(false)
  })

  it('标签名大小写不敏感', () => {
    expect(shouldIgnoreKeyTarget({ tagName: 'input' })).toBe(true)
  })
})
