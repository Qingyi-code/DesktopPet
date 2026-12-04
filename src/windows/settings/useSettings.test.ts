import { describe, it, expect } from 'vitest'
import { applyPatch, useSettings } from './useSettings'
import { DEFAULT_SETTINGS } from '../../services/settings'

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
