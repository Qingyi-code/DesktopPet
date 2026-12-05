import { describe, it, expect } from 'vitest'
import { DEFAULT_SETTINGS, mergeSettings, loadSettings, saveSettings } from './settings'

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

  it('llm 组缺字段时补默认值', () => {
    const s = mergeSettings({ llm: { model: 'gpt-4o' } })
    expect(s.llm.model).toBe('gpt-4o')
    expect(s.llm.baseUrl).toBe('https://api.openai.com/v1')
    expect(s.llm.temperature).toBe(0.7)
    expect(s.llm.allowPlugins).toBe(true)
  })

  it('llm 数值越界被夹回范围', () => {
    const s = mergeSettings({ llm: { temperature: 9, maxTokens: 0 } })
    expect(s.llm.temperature).toBe(2)
    expect(s.llm.maxTokens).toBe(1)
  })

  it('llm 字段类型不对时回落默认值', () => {
    const s = mergeSettings({ llm: { baseUrl: 42, model: '', temperature: 'hot' } })
    expect(s.llm.baseUrl).toBe('https://api.openai.com/v1')
    expect(s.llm.model).toBe('gpt-4o-mini')
    expect(s.llm.temperature).toBe(0.7)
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
