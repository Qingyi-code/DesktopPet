import { describe, it, expect } from 'vitest'
import { listPlugins, togglePlugin, uninstallPlugin, installPlugin, installMessage } from '../../src/services/plugin-admin'
import type { ScannedPlugin } from '../../src/services/plugin-registry'
import { DEFAULT_SETTINGS } from '../../src/services/settings'

function scanned(overrides: Partial<ScannedPlugin>): ScannedPlugin {
  return {
    dir: '/p/a',
    manifest: { id: 'a', name: 'A', version: '1.0.0', contributes: { cards: [{ id: 'c', title: 'C', sizes: [] }] } },
    warnings: [],
    error: null,
    ...overrides,
  }
}

describe('listPlugins', () => {
  it('禁用列表驱动 enabled，坏插件仍列出并带错误', () => {
    const list = listPlugins(
      [scanned({}), scanned({ dir: '/p/b', manifest: null, error: '缺 manifest' })],
      ['a']
    )
    expect(list[0]).toMatchObject({ id: 'a', enabled: false, cardCount: 1 })
    expect(list[1]).toMatchObject({ id: 'b', enabled: true, error: '缺 manifest' })
  })

  it('没有清单时用目录名当 id', () => {
    const list = listPlugins([scanned({ dir: '/x/hello', manifest: null, error: 'x' })], [])
    expect(list[0].id).toBe('hello')
  })
})

describe('togglePlugin', () => {
  it('不修改原对象，重复禁用不重复添加', () => {
    const next = togglePlugin(DEFAULT_SETTINGS, 'p', false)
    const again = togglePlugin(next, 'p', false)
    expect(DEFAULT_SETTINGS.plugins.disabled).toEqual([])
    expect(again.plugins.disabled).toEqual(['p'])
  })

  it('启用时从禁用列表移除', () => {
    const disabled = togglePlugin(DEFAULT_SETTINGS, 'p', false)
    expect(togglePlugin(disabled, 'p', true).plugins.disabled).toEqual([])
  })
})

describe('uninstallPlugin', () => {
  it('调命令并在成功后通知调用方', async () => {
    const calls: string[] = []
    const removed: string[] = []
    await uninstallPlugin('p', {
      invokeFn: async (cmd) => {
        calls.push(cmd)
        return null
      },
      onRemoved: (id) => {
        removed.push(id)
      },
    })
    expect(calls).toEqual(['plugin_uninstall'])
    expect(removed).toEqual(['p'])
  })

  it('命令失败时不通知调用方', async () => {
    let notified = false
    await expect(
      uninstallPlugin('p', {
        invokeFn: async () => {
          throw new Error('插件正在使用')
        },
        onRemoved: () => {
          notified = true
        },
      })
    ).rejects.toThrow(/正在使用/)
    expect(notified).toBe(false)
  })
})

describe('installPlugin', () => {
  it('安装把覆盖标记原样带回来', async () => {
    const calls: string[] = []
    const outcome = await installPlugin({
      invokeFn: async (cmd) => {
        calls.push(cmd)
        return { id: 'com.test.x', replaced: true }
      },
    })
    expect(calls).toEqual(['plugin_install'])
    expect(outcome).toEqual({ id: 'com.test.x', replaced: true })
  })

  it('新装与更新的提示文案不同', () => {
    expect(installMessage({ id: 'com.test.x', replaced: false })).toBe(
      '已安装 com.test.x，回面板添加卡片'
    )
    expect(installMessage({ id: 'com.test.x', replaced: true })).toBe(
      '已更新 com.test.x，回面板即可看到新行为'
    )
  })
})
