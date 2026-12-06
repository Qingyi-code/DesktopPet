import { describe, it, expect } from 'vitest'
import { createCommandRegistry } from '../../src/services/plugin-commands'

describe('createCommandRegistry', () => {
  it('run 用 pluginId:commandId 解析，未注册时 reject 且带 id', async () => {
    const reg = createCommandRegistry()
    let touched = false
    reg.register('p', 'focus', () => {
      touched = true
    })
    await expect(reg.run('p:nope')).rejects.toThrow(/p:nope/)
    expect(touched).toBe(false)
  })

  it('注册的命令能被 run 到，异步命令 await 完成', async () => {
    const reg = createCommandRegistry()
    let done = false
    reg.register('p', 'focus', async () => {
      await Promise.resolve()
      done = true
    })
    await reg.run('p:focus')
    expect(done).toBe(true)
  })

  it('重复注册同 id 覆盖旧的并留 warning', () => {
    const reg = createCommandRegistry()
    const warned: string[] = []
    reg.onWarning((message) => warned.push(message))
    reg.register('p', 'focus', () => {})
    reg.register('p', 'focus', () => {})
    expect(warned.length).toBe(1)
  })

  it('unregisterPlugin 只移除该插件的命令', async () => {
    const reg = createCommandRegistry()
    reg.register('a', 'go', () => {})
    reg.register('b', 'go', () => {})
    reg.unregisterPlugin('a')
    await expect(reg.run('a:go')).rejects.toThrow(/a:go/)
    await expect(reg.run('b:go')).resolves.toBeUndefined()
  })

  it('clear 清空所有插件（窗口重载时用）', async () => {
    const reg = createCommandRegistry()
    reg.register('a', 'go', () => {})
    reg.clear()
    expect(reg.list()).toEqual([])
    await expect(reg.run('a:go')).rejects.toThrow(/a:go/)
  })

  it('list 带 pluginId、id 与标题，空 id 不注册', () => {
    const reg = createCommandRegistry()
    reg.register('p', 'focus', () => {})
    reg.register('p', '', () => {})
    expect(reg.list()).toEqual([{ pluginId: 'p', id: 'focus', title: 'focus' }])
  })
})
