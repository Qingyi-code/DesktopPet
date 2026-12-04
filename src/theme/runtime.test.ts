import { describe, it, expect } from 'vitest'
import { createThemeRuntime, initThemeBridge } from './runtime'
import type { ThemeTarget } from './runtime'
import type { ThemeFile } from './types'
import { DEFAULT_SETTINGS } from '../services/settings'
import type { ColorMode } from '../services/settings'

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
  it('主题 id 不存在时回落 default 并通知 scheme', () => {
    const { root } = fakeRoot()
    const seen: string[] = []
    const rt = createThemeRuntime({
      builtin,
      custom: [],
      systemDark: () => false,
      root,
      onSchemeResolved: (scheme) => seen.push(scheme),
    })
    expect(rt.apply('gone', 'light')).toBe('light')
    expect(seen).toEqual(['light'])
    expect(root.dataset.scheme).toBe('light')
  })

  it('自定义主题优先于内置', () => {
    const { root, vars } = fakeRoot()
    const custom: ThemeFile = {
      $version: 1,
      id: 'plain',
      name: '纯色',
      schemes: {
        light: { colors: { primary: '#111111' } },
        dark: { colors: { primary: '#eeeeee' } },
      },
    }
    const rt = createThemeRuntime({ builtin, custom: [custom], systemDark: () => false, root })
    rt.apply('plain', 'dark')
    expect(vars.get('--dp-color-primary')).toBe('#eeeeee')
    expect(root.dataset.scheme).toBe('dark')
  })

  it('dispose 撤掉写入的变量', () => {
    const { root, vars } = fakeRoot()
    const rt = createThemeRuntime({ builtin, custom: [], systemDark: () => false, root })
    rt.apply('default', 'light')
    expect(vars.size).toBeGreaterThan(0)
    rt.dispose()
    expect(vars.size).toBe(0)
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

    expect(vars.get('--dp-color-primary')).toBe('#0B57D0')
    mode = 'dark'
    fire()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(root.dataset.scheme).toBe('dark')
  })
})
