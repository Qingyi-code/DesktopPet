import { describe, expect, it } from 'vitest'
import type { CardSpec } from '../../src/lib/grid'
import type { PluginModule } from '../../src/lib/plugin-api'
import { configurePluginRuntime, loadCardModule, resetPluginActivation } from '../../src/services/plugin-runtime'
import type { PluginCatalog } from '../../src/services/plugin-registry'

const card: CardSpec = {
  key: 'p:c',
  cardId: 'c',
  title: 'C',
  pluginId: 'p',
  pluginName: 'P',
  defaultSizeId: 's',
  sizes: [{ id: 's', w: 1, h: 1 }],
  window: { width: 640, height: 480, minWidth: 480, minHeight: 360 },
}

function catalogWith(module: PluginModule): PluginCatalog {
  return {
    cards: [card],
    commands: [],
    builtinModules: new Map([['p', module]]),
    versions: new Map([['p', '1.0.0']]),
    filePluginIds: new Set(),
    warnings: [],
  }
}

describe('loadCardModule', () => {
  it('插件 ID 既不在内置也不算磁盘插件时返回 no-code', async () => {
    configurePluginRuntime({ ...catalogWith({ activate() {} }), builtinModules: new Map() })
    const loaded = await loadCardModule(card)
    expect(loaded.status).toBe('no-code')
  })

  it('activate 抛错时返回 failed 并带原因', async () => {
    configurePluginRuntime(
      catalogWith({
        activate() {
          throw new Error('炸了')
        },
      })
    )
    const loaded = await loadCardModule(card)
    expect(loaded.status).toBe('failed')
    expect(loaded.error).toBe('炸了')
  })

  it('声明的组件没 registerCard 时返回 failed', async () => {
    configurePluginRuntime(catalogWith({ activate() {} }))
    const loaded = await loadCardModule(card)
    expect(loaded.status).toBe('failed')
    expect(loaded.error).toContain('没有注册组件')
  })

  it('resetPluginActivation 后重试能重新激活，而不是一直吃缓存里的失败', async () => {
    let attempt = 0
    const flaky: PluginModule = {
      activate(ctx) {
        attempt += 1
        if (attempt === 1) throw new Error('首次失败')
        ctx.registerCard('c', { mount() {} })
      },
    }
    configurePluginRuntime(catalogWith(flaky))

    expect((await loadCardModule(card)).status).toBe('failed')
    // 不重置的话第二次仍读缓存，用户点"重试"没有任何效果
    expect((await loadCardModule(card)).status).toBe('failed')

    resetPluginActivation('p')
    expect((await loadCardModule(card)).status).toBe('ok')
  })
})
