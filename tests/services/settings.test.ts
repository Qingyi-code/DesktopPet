import { describe, it, expect } from 'vitest'
import { DEFAULT_SETTINGS, mergeSettings, loadSettings, saveSettings } from '../../src/services/settings'

describe('mergeSettings', () => {
  it('缺失字段用默认值补齐', () => {
    const s = mergeSettings({ general: { themeId: 'plain' } })
    expect(s.general.themeId).toBe('plain')
    expect(s.general.colorMode).toBe('system')
    expect(s.pet.scale).toBe(1)
  })

  it('非对象输入整体回落默认值', () => {
    expect(mergeSettings('null')).toEqual(DEFAULT_SETTINGS)
    expect(mergeSettings([])).toEqual(DEFAULT_SETTINGS)
    expect(mergeSettings('{ bad json')).toEqual(DEFAULT_SETTINGS)
    expect(mergeSettings(undefined)).toEqual(DEFAULT_SETTINGS)
  })

  it('数组字段不会被对象合并吃掉', () => {
    const s = mergeSettings({ pet: { idleRotateMs: [1000, 2000] }, plugins: { disabled: ['a'] } })
    expect(s.pet.idleRotateMs).toEqual([1000, 2000])
    expect(s.plugins.disabled).toEqual(['a'])
  })

  it('不修改 DEFAULT_SETTINGS', () => {
    mergeSettings({ plugins: { disabled: ['a'] } })
    expect(DEFAULT_SETTINGS.plugins.disabled).toEqual([])
  })

  it('旧设置缺主题字段时补默认值', () => {
    const merged = mergeSettings({ general: { themeId: 'default' } })
    expect(merged.general.themes).toEqual([])
    expect(merged.general.currentTheme).toBeNull()
    expect(merged.general.themeDirty).toBe(false)
  })

  it('加载时把 v1 主题补成 v2', () => {
    const s = mergeSettings({
      general: {
        themes: [
          {
            $version: 1,
            id: 'old',
            name: '旧',
            schemes: { light: { colors: { primary: '#112233' } }, dark: { colors: {} } },
          },
        ],
      },
    })
    expect(s.general.themes[0].$version).toBe(2)
    expect(s.general.themes[0].source).toEqual({
      seed: '#112233',
      variant: 'tonalSpot',
      contrast: 0,
    })
  })

  it('损坏的主题字段被纠正成空库与默认快照', () => {
    const merged = mergeSettings({ general: { themes: 'oops', currentTheme: 42 } })
    expect(merged.general.themes).toEqual([])
    expect(merged.general.currentTheme).toBeNull()

    const brokenGeneral = mergeSettings({ general: 'oops' })
    expect(brokenGeneral.general.themes).toEqual([])
    expect(brokenGeneral.general.themeId).toBe('default')
  })

  it('列数缺失或非法回落 8，越界钳到 4–12', () => {
    expect(DEFAULT_SETTINGS.panel.cols).toBe(8)
    expect(mergeSettings({}).panel.cols).toBe(8)
    expect(mergeSettings({ panel: { cols: 4 } }).panel.cols).toBe(4)
    expect(mergeSettings({ panel: { cols: 3 } }).panel.cols).toBe(4)
    expect(mergeSettings({ panel: { cols: 13 } }).panel.cols).toBe(12)
    expect(mergeSettings({ panel: { cols: '9' } }).panel.cols).toBe(8)
    expect(mergeSettings({ panel: 'oops' }).panel.cols).toBe(8)
  })

  it('panel 背景字段缺失时补默认值', () => {
    const s = mergeSettings({})
    expect(s.panel.background).toBe('theme')
    expect(s.panel.wallpaper).toBeNull()
    expect(s.panel.cardBlur).toBe(12)
  })

  it('非法背景模式回落 theme', () => {
    const s = mergeSettings({ panel: { background: 'wallpaper' } })
    expect(s.panel.background).toBe('theme')
  })

  it('wallpaper 只接受字符串或 null，其他回落 null', () => {
    expect(mergeSettings({ panel: { wallpaper: 'a.png' } }).panel.wallpaper).toBe('a.png')
    expect(mergeSettings({ panel: { wallpaper: 42 } }).panel.wallpaper).toBeNull()
  })

  it('cardBlur 钳制到 0–40', () => {
    expect(mergeSettings({ panel: { cardBlur: -5 } }).panel.cardBlur).toBe(0)
    expect(mergeSettings({ panel: { cardBlur: 80 } }).panel.cardBlur).toBe(40)
    expect(mergeSettings({ panel: { cardBlur: 'x' } }).panel.cardBlur).toBe(12)
  })

  it('cardRadius 缺失补 14', () => {
    expect(mergeSettings({}).panel.cardRadius).toBe(14)
  })

  it('cardRadius 钳制到 0–24', () => {
    expect(mergeSettings({ panel: { cardRadius: -5 } }).panel.cardRadius).toBe(0)
    expect(mergeSettings({ panel: { cardRadius: 80 } }).panel.cardRadius).toBe(24)
    expect(mergeSettings({ panel: { cardRadius: 'x' } }).panel.cardRadius).toBe(14)
  })

  it('旧 llm 组迁成一条模型并清掉旧字段', () => {
    const s = mergeSettings({
      llm: { baseUrl: 'http://old/v1', model: 'm', temperature: 1, maxTokens: 9, allowPlugins: false },
    })
    expect(s.llm.models).toHaveLength(1)
    expect(s.llm.models[0]).toMatchObject({
      id: 'default',
      type: 'openai',
      baseUrl: 'http://old/v1',
      model: 'm',
    })
    expect(s.llm.activeId).toBe('default')
    expect(s.llm.allowPlugins).toBe(false)
    expect('baseUrl' in s.llm).toBe(false)
  })

  it('显式空模型列表不被默认值补回', () => {
    const s = mergeSettings({ llm: { models: [] } })
    expect(s.llm.models).toEqual([])
    expect(s.llm.activeId).toBeNull()
    expect(DEFAULT_SETTINGS.llm.models).toHaveLength(1)
  })

  it('llm 组不是对象时回落默认模型', () => {
    const s = mergeSettings({ llm: 42 })
    expect(s.llm.models).toEqual(DEFAULT_SETTINGS.llm.models)
    expect(s.llm.activeId).toBe('default')
    expect(s.llm.allowPlugins).toBe(true)
  })
})

describe('loadSettings / saveSettings', () => {
  it('读取后补默认值', async () => {
    const s = await loadSettings(async () => ({ general: { colorMode: 'dark' } }))
    expect(s.general.colorMode).toBe('dark')
    expect(s.panel.cardOpacity).toBe(1)
  })

  it('保存时把整份设置交给后端', async () => {
    const calls: Array<{ cmd: string; args: unknown }> = []
    await saveSettings(DEFAULT_SETTINGS, async (cmd, args) => {
      calls.push({ cmd, args })
      return null
    })
    expect(calls[0].cmd).toBe('save_settings')
    expect(calls[0].args).toEqual({ settings: DEFAULT_SETTINGS })
  })

  it('不可序列化的设置就地报错', async () => {
    const broken = { ...DEFAULT_SETTINGS } as unknown as Record<string, unknown>
    broken.self = broken
    await expect(saveSettings(broken as never, async () => null)).rejects.toThrow(/设置/)
  })
})
