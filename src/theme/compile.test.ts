import { describe, it, expect } from 'vitest'
import { compileTheme, resolveScheme, toCssVars } from './compile'
import type { ThemeFile } from './types'

const builtin: ThemeFile = {
  $version: 1,
  id: 'default',
  name: '默认',
  shape: { 'radius-md': '14px' },
  schemes: {
    light: { colors: { primary: '#0B57D0', surface: '#FBFCFF' } },
    dark: { colors: { primary: '#8AB4F8', surface: '#10161E' } },
  },
}

describe('compileTheme', () => {
  it('缺失 scheme 的字段用内置主题补，两个 scheme 都要独立完整', () => {
    const { theme, warnings } = compileTheme(
      { $version: 1, id: 'x', name: 'X', schemes: { light: { colors: { primary: '#111' } } } },
      builtin
    )
    expect(theme.schemes.light.colors.primary).toBe('#111')
    expect(theme.schemes.light.colors.surface).toBe('#FBFCFF')
    expect(theme.schemes.dark.colors.primary).toBe('#8AB4F8')
    expect(warnings.length).toBe(1)
  })

  it('id 非法或与内置重名时回落内置主题', () => {
    expect(compileTheme({ $version: 1, id: '', name: '', schemes: {} }, builtin).theme.id).toBe(
      'default'
    )
    expect(
      compileTheme(
        { $version: 1, id: 'default', name: 'x', schemes: { light: { colors: {} } } },
        builtin
      ).theme.id
    ).toBe('default')
  })

  it('非对象输入整体回落并给 warning', () => {
    const { theme, warnings } = compileTheme('{{{', builtin)
    expect(theme).toEqual(builtin)
    expect(warnings.length).toBe(1)
  })

  it('非字符串色值被丢弃', () => {
    const { theme } = compileTheme(
      { $version: 1, id: 'x', name: 'X', schemes: { light: { colors: { primary: 42, surface: '#fff' } } } },
      builtin
    )
    expect(theme.schemes.light.colors.primary).toBe('#0B57D0')
    expect(theme.schemes.light.colors.surface).toBe('#fff')
  })
})

describe('resolveScheme', () => {
  it('三种模式', () => {
    expect(resolveScheme('system', true)).toBe('dark')
    expect(resolveScheme('system', false)).toBe('light')
    expect(resolveScheme('light', true)).toBe('light')
    expect(resolveScheme('dark', false)).toBe('dark')
  })
})

describe('toCssVars', () => {
  it('输出完整变量名并带 shape', () => {
    const vars = toCssVars(builtin, 'light')
    expect(vars['--dp-color-primary']).toBe('#0B57D0')
    expect(vars['--dp-shape-radius-md']).toBe('14px')
  })
})
