import { describe, it, expect } from 'vitest'
import { createThemeRuntime, initThemeBridge } from '../../src/theme/runtime'
import type { ThemeTarget } from '../../src/theme/runtime'
import { subscribeScheme } from '../../src/theme/scheme'
import type { ThemeFile } from '../../src/theme/types'
import { DEFAULT_SETTINGS } from '../../src/services/settings'
import type { ColorMode } from '../../src/services/settings'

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

/** 同一组 scheme、不同色值：用来验证"换主题也要通知" */
const other: ThemeFile = {
  $version: 2,
  id: 'other',
  name: '另一个',
  source: { seed: '#111111', variant: 'tonalSpot', contrast: 0 },
  schemes: {
    light: { colors: { primary: '#111111' } },
    dark: { colors: { primary: '#EEEEEE' } },
  },
}

function fakeRoot(): { root: ThemeTarget; vars: Map<string, string> } {
  const vars = new Map<string, string>()
  return {
    vars,
    root: {
      style: {
        setProperty: (name: string, value: string) => {
          vars.set(name, value)
        },
        removeProperty: (name: string) => {
          vars.delete(name)
        },
      },
      dataset: {},
    },
  }
}

describe('createThemeRuntime', () => {
  it('应用主题写入变量并通知 scheme', () => {
    const { root, vars } = fakeRoot()
    const seen: string[] = []
    const rt = createThemeRuntime({
      systemDark: () => false,
      root,
      onSchemeResolved: (scheme) => seen.push(scheme),
    })
    expect(rt.apply(builtin, 'light')).toBe('light')
    expect(vars.get('--md-sys-color-primary')).toBe('#0B57D0')
    expect(vars.has('--dp-color-primary')).toBe(false)
    expect(seen).toEqual(['light'])
    expect(root.dataset.scheme).toBe('light')
  })

  it('自定义主题直接覆盖内置色值', () => {
    const { root, vars } = fakeRoot()
    const rt = createThemeRuntime({ systemDark: () => false, root })
    rt.apply(other, 'dark')
    expect(vars.get('--md-sys-color-primary')).toBe('#EEEEEE')
    expect(root.dataset.scheme).toBe('dark')
  })

  it('dispose 撤掉写入的变量', () => {
    const { root, vars } = fakeRoot()
    const rt = createThemeRuntime({ systemDark: () => false, root })
    rt.apply(builtin, 'light')
    expect(vars.size).toBeGreaterThan(0)
    rt.dispose()
    expect(vars.size).toBe(0)
  })

  it('同一 scheme 下换主题也要通知插件', () => {
    const applied: string[] = []
    const off = subscribeScheme((scheme) => applied.push(scheme))
    const rt = createThemeRuntime({ systemDark: () => false, root: fakeRoot().root })
    rt.apply(builtin, 'light')
    rt.apply(other, 'light')
    off()
    expect(applied).toEqual(['light', 'light'])
  })

  it('重复应用同一主题不重复通知', () => {
    const applied: string[] = []
    const off = subscribeScheme(() => applied.push('x'))
    const rt = createThemeRuntime({ systemDark: () => false, root: fakeRoot().root })
    rt.apply(builtin, 'light')
    rt.apply(builtin, 'light')
    off()
    expect(applied).toHaveLength(1)
  })
})

describe('initThemeBridge', () => {
  it('收到广播后重新读设置并重画', async () => {
    const { root, vars } = fakeRoot()
    let mode: ColorMode = 'light'
    let fire: () => void = () => {}

    await initThemeBridge({
      load: async () => ({
        ...DEFAULT_SETTINGS,
        general: { ...DEFAULT_SETTINGS.general, colorMode: mode },
      }),
      listen: async (cb) => {
        fire = cb
        return () => {}
      },
      systemDark: () => false,
      root,
    })

    expect(vars.get('--md-sys-color-primary')).toBe('#495d92')
    mode = 'dark'
    fire()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(root.dataset.scheme).toBe('dark')
  })

  it('colorMode 为 system 时系统明暗切换重新应用', async () => {
    const { root } = fakeRoot()
    let systemDark = false
    let watch: () => void = () => {}

    await initThemeBridge({
      load: async () => DEFAULT_SETTINGS,
      listen: async () => () => {},
      systemDark: () => systemDark,
      watchSystem: (cb) => {
        watch = cb
        return () => {}
      },
      root,
    })

    expect(root.dataset.scheme).toBe('light')
    systemDark = true
    watch()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(root.dataset.scheme).toBe('dark')
  })

  it('colorMode 非 system 时系统明暗切换不覆盖用户选择', async () => {
    const { root } = fakeRoot()
    let systemDark = false
    let watch: () => void = () => {}

    await initThemeBridge({
      load: async () => ({
        ...DEFAULT_SETTINGS,
        general: { ...DEFAULT_SETTINGS.general, colorMode: 'light' },
      }),
      listen: async () => () => {},
      systemDark: () => systemDark,
      watchSystem: (cb) => {
        watch = cb
        return () => {}
      },
      root,
    })

    systemDark = true
    watch()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(root.dataset.scheme).toBe('light')
  })
})
