import { describe, it, expect } from 'vitest'
import { reactive } from 'vue'
import { DEFAULT_SETTINGS } from '../services/settings'
import {
  applyTheme,
  currentOf,
  deleteTheme,
  effectiveOf,
  exportOf,
  resetToken,
  saveCurrent,
  swatchesOf,
  themeSlug,
  updateToken,
} from './library'
import type { ThemeFile } from './types'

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

  it('编辑只改指定 scheme，并置脏', () => {
    const next = updateToken(withThemes([]), 'dark', 'surface', '#000', builtin)
    expect(next.currentTheme?.schemes.dark.colors.surface).toBe('#000')
    expect(next.currentTheme?.schemes.light.colors.surface).toBe(
      builtin.schemes.light.colors.surface
    )
    expect(next.themeDirty).toBe(true)
  })

  it('单 token 恢复默认', () => {
    const edited = updateToken(withThemes([]), 'light', 'surface', '#000', builtin)
    const next = resetToken(edited, 'light', 'surface', builtin)
    expect(next.currentTheme?.schemes.light.colors.surface).toBe(
      builtin.schemes.light.colors.surface
    )
  })

  it('来源是默认时保存新建 custom-1，并拒绝重名', () => {
    const edited = updateToken(withThemes([]), 'light', 'surface', '#000', builtin)
    const saved = saveCurrent(edited, '我的主题', builtin)
    expect(saved.error).toBeUndefined()
    expect(saved.general.themes.map((t) => t.id)).toEqual(['custom-1'])
    expect(saved.general.themeId).toBe('custom-1')
    expect(saved.general.themeDirty).toBe(false)
    const dup = saveCurrent(applyTheme(saved.general, 'default', builtin), '我的主题', builtin)
    expect(dup.error).toContain('同名')
  })

  it('来源是库条目时保存覆盖它而不是新增', () => {
    const first = saveCurrent(
      updateToken(withThemes([]), 'light', 'surface', '#000', builtin),
      'A',
      builtin
    ).general
    const second = saveCurrent(updateToken(first, 'light', 'surface', '#222', builtin), 'B', builtin)
      .general
    expect(second.themes).toHaveLength(1)
    expect(second.themes[0].id).toBe('custom-1')
    expect(second.themes[0].name).toBe('B')
  })

  it('删除当前来源：保留配色、来源回默认、置脏', () => {
    const saved = saveCurrent(
      updateToken(withThemes([]), 'light', 'surface', '#000', builtin),
      'A',
      builtin
    ).general
    const next = deleteTheme(saved, 'custom-1')
    expect(next.themes).toEqual([])
    expect(next.themeId).toBe('default')
    expect(currentOf(next, builtin).schemes.light.colors.surface).toBe('#000')
    expect(next.themeDirty).toBe(true)
  })

  it('导出默认主题时改写 id 与名字', () => {
    const exported = exportOf(withThemes([]), 'default', builtin)
    expect(exported.id).toBe('custom-default')
    expect(exported.name).toBe(`${builtin.name}（自定义）`)
    expect(exported.schemes.light.colors).toEqual(builtin.schemes.light.colors)
  })

  it('色卡取四个关键色，明暗各一排', () => {
    const swatches = swatchesOf(currentOf(withThemes([]), builtin))
    expect(swatches.light).toHaveLength(4)
    expect(swatches.dark).toHaveLength(4)
  })

  it('文件名规范化', () => {
    expect(themeSlug('午夜.json')).toBe('')
    expect(themeSlug('my.theme.json')).toBe('my.theme')
  })

  it('设置被 Vue 包成响应式后仍能读写当前主题（代理不能交给 structuredClone）', () => {
    const edited = reactive(
      updateToken(withThemes([]), 'light', 'surface', '#000', builtin)
    )
    expect(() => currentOf(edited, builtin)).not.toThrow()
    expect(currentOf(edited, builtin).schemes.light.colors.surface).toBe('#000')

    const saved = saveCurrent(edited, 'A', builtin)
    expect(saved.error).toBeUndefined()
    expect(saved.general.themes[0].schemes.light.colors.surface).toBe('#000')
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

  it('来源指向库条目但快照丢失时保存新建而不是覆盖', () => {
    const saved = saveCurrent(
      updateToken(withThemes([]), 'light', 'surface', '#000', builtin),
      'A',
      builtin
    ).general
    const lost = { ...saved, currentTheme: null }
    const next = saveCurrent(lost, 'B', builtin)
    expect(next.general.themes.map((theme) => theme.id)).toEqual(['custom-1', 'custom-2'])
    expect(next.general.themeId).toBe('custom-2')
  })
})
