import { describe, it, expect } from 'vitest'
import { reactive } from 'vue'
import { DEFAULT_SETTINGS } from '../../src/services/settings'
import { generateColors } from '../../src/theme/generate'
import * as library from '../../src/theme/library'
import {
  addGeneratedTheme,
  applyTheme,
  currentOf,
  deleteTheme,
  effectiveOf,
  exportOf,
  swatchesOf,
  themeSlug,
} from '../../src/theme/library'
import type { ThemeFile, ThemeSource } from '../../src/theme/types'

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

function withThemes(themes: ThemeFile[]) {
  return { ...DEFAULT_SETTINGS.general, themes }
}

describe('主题库', () => {
  it('应用部分主题后，未写的 token 回默认', () => {
    const general = withThemes([
      {
        $version: 2,
        id: 'x',
        name: 'X',
        source: { seed: '#111111', variant: 'tonalSpot', contrast: 0 },
        schemes: { light: { colors: { primary: '#111' } }, dark: { colors: {} } },
      },
    ])
    const next = applyTheme(general, 'x', builtin)
    expect(currentOf(next, builtin).schemes.light.colors.primary).toBe('#111')
    expect(currentOf(next, builtin).schemes.light.colors.surface).toBe(
      builtin.schemes.light.colors.surface
    )
    expect(next.themeDirty).toBe(false)
  })

  it('色卡取 5 个关键角色', () => {
    expect(swatchesOf(builtin).light).toHaveLength(5)
    expect(swatchesOf(builtin).dark).toHaveLength(5)
  })

  it('导出默认主题时改写 id 与名字', () => {
    const exported = exportOf(withThemes([]), 'default', builtin)
    expect(exported.id).toBe('custom-default')
    expect(exported.name).toBe(`${builtin.name}（自定义）`)
    expect(exported.schemes.light.colors).toEqual(builtin.schemes.light.colors)
  })

  it('文件名规范化', () => {
    expect(themeSlug('午夜.json')).toBe('')
    expect(themeSlug('my.theme.json')).toBe('my.theme')
  })

  it('设置被 Vue 包成响应式后仍能读写当前主题（代理不能交给 structuredClone）', () => {
    const generated = reactive(
      addGeneratedTheme(withThemes([]), builtin.source, 'A', builtin).general
    )
    expect(() => currentOf(generated, builtin)).not.toThrow()
    expect(currentOf(generated, builtin).shape?.['radius-md']).toBe('14px')
  })

  it('损坏的当前快照回落默认主题', () => {
    const general = {
      ...withThemes([]),
      currentTheme: { id: 'x' } as unknown as ThemeFile,
    }
    expect(currentOf(general, builtin)).toEqual(builtin)
  })

  it('条目缺 scheme 或缺 schemes 时用内置主题补全', () => {
    const half = {
      $version: 2,
      id: 'half',
      name: '半',
      source: { seed: '#000000', variant: 'tonalSpot', contrast: 0 },
      schemes: {},
    } as ThemeFile
    expect(effectiveOf(half, builtin).schemes.light.colors).toEqual(builtin.schemes.light.colors)
    expect(effectiveOf(half, builtin).schemes.dark.colors).toEqual(builtin.schemes.dark.colors)

    const broken = { $version: 2, id: 'broken', name: 'B' } as unknown as ThemeFile
    expect(effectiveOf(broken, builtin).schemes.light.colors).toEqual(builtin.schemes.light.colors)
  })
})

it('覆盖式生成与另存函数已按规范移除', () => {
  for (const gone of ['regenerateTheme', 'saveCurrent', 'updateShape', 'resetShape']) {
    expect(gone in library).toBe(false)
  }
})

describe('addGeneratedTheme', () => {
  const source: ThemeSource = { seed: '#FF0000', variant: 'vibrant', contrast: 0.5 }

  it('生成明暗两套配色入库并应用', () => {
    const next = addGeneratedTheme(withThemes([]), source, '我的主题', builtin)
    expect(next.error).toBeUndefined()
    expect(next.general.themes.map((t) => t.id)).toEqual(['custom-1'])
    expect(next.general.themes[0].name).toBe('我的主题')
    expect(next.general.themes[0].source).toEqual(source)
    expect(next.general.themeId).toBe('custom-1')
    expect(next.general.currentTheme?.schemes.light.colors.primary).toBe(
      generateColors(source, 'light').primary
    )
    expect(next.general.currentTheme?.schemes.dark.colors.primary).toBe(
      generateColors(source, 'dark').primary
    )
    expect(next.general.themeDirty).toBe(false)
  })

  it('空名与纯空格拒绝', () => {
    expect(addGeneratedTheme(withThemes([]), source, '', builtin).error).toBe('名称不能为空')
    expect(addGeneratedTheme(withThemes([]), source, '   ', builtin).error).toBe('名称不能为空')
  })

  it('拒绝与现有条目及内置主题重名', () => {
    const general = addGeneratedTheme(withThemes([]), source, 'A', builtin).general
    expect(addGeneratedTheme(general, source, 'A', builtin).error).toContain('同名')
    expect(addGeneratedTheme(withThemes([]), source, builtin.name, builtin).error).toContain('同名')
  })

  it('连续添加 id 递增', () => {
    const first = addGeneratedTheme(withThemes([]), source, 'A', builtin).general
    const second = addGeneratedTheme(first, source, 'B', builtin)
    expect(second.general.themes.map((t) => t.id)).toEqual(['custom-1', 'custom-2'])
    expect(second.general.themeId).toBe('custom-2')
  })
})

describe('deleteTheme', () => {
  it('删除使用中的主题：回默认主题配色，不残留被删主题的色', () => {
    const generated = addGeneratedTheme(withThemes([]), builtin.source, 'A', builtin).general
    const next = deleteTheme(generated, 'custom-1', builtin)
    expect(next.themes).toEqual([])
    expect(next.themeId).toBe('default')
    expect(next.currentTheme).toBeNull()
  })

  it('删除非使用中的主题：只删条目，应用中的不动', () => {
    const first = addGeneratedTheme(withThemes([]), builtin.source, 'A', builtin).general
    const second = addGeneratedTheme(first, builtin.source, 'B', builtin).general
    const next = deleteTheme(second, 'custom-1', builtin)
    expect(next.themes.map((t) => t.id)).toEqual(['custom-2'])
    expect(next.themeId).toBe('custom-2')
    expect(currentOf(next, builtin).name).toBe('B')
  })
})
