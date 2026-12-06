import { describe, it, expect } from 'vitest'
import { applyPatch, useSettings } from '../../../src/windows/settings/useSettings'
import { DEFAULT_SETTINGS } from '../../../src/services/settings'

describe('applyPatch', () => {
  it('只改指定分组，其余保持', () => {
    const next = applyPatch(DEFAULT_SETTINGS, { general: { closePanel: 'quit' } })
    expect(next.general.closePanel).toBe('quit')
    expect(next.general.colorMode).toBe('system')
    expect(next.pet.scale).toBe(1)
  })

  it('不修改传入对象', () => {
    applyPatch(DEFAULT_SETTINGS, { plugins: { disabled: ['a'] } })
    expect(DEFAULT_SETTINGS.plugins.disabled).toEqual([])
  })

  it('数组整份替换', () => {
    const next = applyPatch(DEFAULT_SETTINGS, { plugins: { disabled: ['a', 'b'] } })
    expect(next.plugins.disabled).toEqual(['a', 'b'])
  })

  it('改别的分组不会丢掉 llm 组', () => {
    const next = applyPatch(DEFAULT_SETTINGS, { general: { colorMode: 'dark' } })
    expect(next.llm.models).toEqual(DEFAULT_SETTINGS.llm.models)
  })

  it('llm 分组可单独改 activeId，模型列表保持', () => {
    const next = applyPatch(DEFAULT_SETTINGS, { llm: { activeId: 'other' } })
    expect(next.llm.activeId).toBe('other')
    expect(next.llm.models).toHaveLength(1)
  })
})

describe('useSettings', () => {
  it('update 立即写盘并广播', async () => {
    const saved: unknown[] = []
    const emits: string[] = []
    const { settings, update } = useSettings({
      load: async () => DEFAULT_SETTINGS,
      save: async (next) => {
        saved.push(next)
      },
      emit: async (event) => {
        emits.push(event)
      },
    })
    await update({ general: { colorMode: 'dark' } })
    expect(settings.value.general.colorMode).toBe('dark')
    expect(saved.length).toBe(1)
    expect(emits).toEqual(['dp://settings-changed'])
  })

  it('写盘失败时回滚并抛出', async () => {
    const { settings, update } = useSettings({
      load: async () => DEFAULT_SETTINGS,
      save: async () => {
        throw new Error('disk full')
      },
      emit: async () => {},
    })
    await expect(update({ general: { colorMode: 'dark' } })).rejects.toThrow(/disk full/)
    expect(settings.value.general.colorMode).toBe('system')
  })
})
