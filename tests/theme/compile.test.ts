import { describe, it, expect } from 'vitest'
import { compileTheme, parseThemeFile, resolveScheme, toCssVars } from '../../src/theme/compile'
import { exportOf, serializeTheme } from '../../src/theme/library'
import { DEFAULT_SETTINGS } from '../../src/services/settings'
import type { ThemeFile } from '../../src/theme/types'
import defaultThemeJson from '../../src/theme/default.json'

const builtin: ThemeFile = {
  $version: 2,
  id: 'default',
  name: '默认',
  source: { seed: '#0B57D0', variant: 'tonalSpot', contrast: 0 },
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

  it('成功色是合法 token，未知 token 被丢弃', () => {
    const { theme, warnings } = compileTheme(
      {
        $version: 1,
        id: 'x',
        name: 'X',
        schemes: {
          light: { colors: { success: '#123456', 'not-a-token': '#fff' } },
          dark: { colors: {} },
        },
      },
      builtin
    )
    expect(theme.schemes.light.colors.success).toBe('#123456')
    expect(theme.schemes.light.colors['not-a-token']).toBeUndefined()
    expect(warnings.join()).toContain('not-a-token')
  })

  it('v1 主题编译成 v2，source 由 primary 推导', () => {
    const { theme } = compileTheme(
      {
        $version: 1,
        id: 'x',
        name: 'X',
        schemes: { light: { colors: { primary: '#112233', 'not-a-token': '#fff' } } },
      },
      builtin
    )
    expect(theme.$version).toBe(2)
    expect(theme.source).toEqual({ seed: '#112233', variant: 'tonalSpot', contrast: 0 })
    expect(theme.schemes.light.colors.primary).toBe('#112233')
    expect(theme.schemes.light.colors['not-a-token']).toBeUndefined()
  })

  it('内置主题两套都带 success', () => {
    const theme = defaultThemeJson as unknown as ThemeFile
    expect(theme.schemes.light.colors.success).toBeTypeOf('string')
    expect(theme.schemes.dark.colors.success).toBeTypeOf('string')
  })
})

describe('parseThemeFile', () => {
  it('导入解析：合法文件保留部分 token', () => {
    const result = parseThemeFile(
      { $version: 1, id: 'x.y', name: 'X', schemes: { light: { colors: { primary: '#111' } } } },
      { fallbackId: 'file' }
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.theme.id).toBe('x.y')
      expect(result.theme.schemes.light.colors.primary).toBe('#111')
      expect(result.theme.schemes.dark.colors).toEqual({})
    }
  })

  it('导入解析：坏输入各自报错', () => {
    expect(parseThemeFile('{{', { fallbackId: 'file' }).ok).toBe(false)
    expect(parseThemeFile({ id: 'x' }, { fallbackId: 'file' })).toEqual({
      ok: false,
      reason: 'no-schemes',
    })
    expect(parseThemeFile({ id: 'default', schemes: {} }, { fallbackId: 'file' }).ok).toBe(false)
    expect(parseThemeFile({ id: '', schemes: {} }, { fallbackId: '' }).ok).toBe(false)
  })

  it('导入解析：缺 id 用文件名', () => {
    const result = parseThemeFile({ schemes: { light: { colors: {} } } }, { fallbackId: 'my-theme' })
    expect(result.ok && result.theme.id).toBe('my-theme')
  })

  it('导出的默认主题能被再解析（保存→分享→导入闭环）', () => {
    const exported = exportOf({ ...DEFAULT_SETTINGS.general }, 'default', builtin)
    const result = parseThemeFile(JSON.parse(serializeTheme(exported)), { fallbackId: 'file' })
    expect(result.ok).toBe(true)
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
    expect(vars['--md-sys-color-primary']).toBe('#0B57D0')
    expect(vars['--dp-shape-radius-md']).toBe('14px')
  })

  it('toCssVars 只写 md 颜色与 dp 圆角，未知 key 不写', () => {
    const theme = {
      ...builtin,
      schemes: {
        ...builtin.schemes,
        light: { colors: { primary: '#123456', 'not-a-token': '#fff' } },
      },
    }
    const vars = toCssVars(theme, 'light')
    expect(vars['--md-sys-color-primary']).toBe('#123456')
    expect(vars['--dp-color-primary']).toBeUndefined()
    expect(vars['--md-sys-color-not-a-token']).toBeUndefined()
    expect(vars['--dp-shape-radius-md']).toBe('14px')
  })
})
