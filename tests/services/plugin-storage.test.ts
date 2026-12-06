import { describe, expect, it } from 'vitest'
import { createInstanceStorage, createSharedStorage } from '../../src/services/plugin-storage'

interface Call {
  command: string
  args: Record<string, unknown>
}

function recorder(): { calls: Call[]; invokeFn: (command: string, args?: Record<string, unknown>) => Promise<unknown> } {
  const calls: Call[] = []
  return {
    calls,
    invokeFn: async (command, args = {}) => {
      calls.push({ command, args })
      if (command === 'plugin_storage_get') return 'value'
      if (command === 'plugin_storage_keys') return ['a', 'b']
      return null
    },
  }
}

describe('createInstanceStorage', () => {
  it('每次调用都带上 instanceId', async () => {
    const { calls, invokeFn } = recorder()
    const storage = createInstanceStorage('com.test.p', 'inst_A', invokeFn)
    await storage.get('text')
    await storage.set('text', 'hi')
    expect(calls[0].args).toMatchObject({ pluginId: 'com.test.p', instanceId: 'inst_A', key: 'text' })
    expect(calls[1].args).toMatchObject({ pluginId: 'com.test.p', instanceId: 'inst_A' })
  })

  it('get 原样返回后端读到的值', async () => {
    const { invokeFn } = recorder()
    const storage = createInstanceStorage('p', 'i', invokeFn)
    expect(await storage.get('text')).toBe('value')
  })
})

describe('createSharedStorage', () => {
  it('不带 instanceId，避免串到某个实例段', async () => {
    const { calls, invokeFn } = recorder()
    const storage = createSharedStorage('com.test.p', invokeFn)
    await storage.set('k', 1)
    expect(calls[0].args.instanceId).toBeUndefined()
  })

  it('set(undefined) 当删除传，不当成写 null', async () => {
    const { calls, invokeFn } = recorder()
    const storage = createSharedStorage('p', invokeFn)
    await storage.set('k', undefined)
    expect(calls[0].command).toBe('plugin_storage_set')
    expect(calls[0].args.value).toBeNull()
  })

  it('不可序列化的值就地报错，并指出是哪个 key', async () => {
    const { invokeFn } = recorder()
    const storage = createSharedStorage('p', invokeFn)
    const circular: Record<string, unknown> = {}
    circular.self = circular
    await expect(storage.set('loop', circular)).rejects.toThrow(/loop/)
  })
})
