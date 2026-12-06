import { describe, expect, it } from 'vitest'
import { applyDisabled, loadPluginCatalog, manifestToCards } from '../../src/services/plugin-registry'
import type { PluginManifest } from '../../src/services/plugin-registry'

function manifest(overrides: Partial<PluginManifest> = {}): PluginManifest {
  return {
    id: 'com.test.pomodoro',
    name: '番茄钟',
    version: '1.0.0',
    contributes: {
      cards: [
        {
          id: 'pomodoro',
          title: '番茄钟',
          defaultSize: 'medium',
          sizes: [
            { id: 'small', w: 2, h: 2 },
            { id: 'medium', w: 3, h: 4 },
          ],
        },
      ],
    },
    ...overrides,
  }
}

describe('applyDisabled', () => {
  it('禁用插件后卡片、版本、源码标记一起消失', () => {
    const catalog = {
      cards: manifestToCards(manifest()),
      commands: [{ pluginId: 'com.test.pomodoro', id: 'go', title: 'Go' }],
      builtinModules: new Map<string, never>(),
      versions: new Map([['com.test.pomodoro', '1.0.0']]),
      filePluginIds: new Set(['com.test.pomodoro']),
      warnings: [],
    }
    const next = applyDisabled(catalog as never, ['com.test.pomodoro']) as typeof catalog
    expect(next.cards).toEqual([])
    expect(next.commands).toEqual([])
    expect(next.versions.size).toBe(0)
    expect(next.filePluginIds.size).toBe(0)
    expect(catalog.cards.length).toBe(1)
  })
})

describe('manifestToCards', () => {
  it('把清单映射成带插件身份的卡片', () => {
    const [card] = manifestToCards(manifest())
    expect(card.key).toBe('com.test.pomodoro:pomodoro')
    expect(card.cardId).toBe('pomodoro')
    expect(card.pluginId).toBe('com.test.pomodoro')
    expect(card.pluginName).toBe('番茄钟')
    expect(card.title).toBe('番茄钟')
    expect(card.defaultSizeId).toBe('medium')
    expect(card.sizes).toHaveLength(2)
  })

  it('defaultSize 写错时回落到第一档', () => {
    const [card] = manifestToCards(
      manifest({
        contributes: {
          cards: [
            {
              id: 'c',
              title: 'C',
              defaultSize: 'nope',
              sizes: [
                { id: 'a', w: 1, h: 1 },
                { id: 'b', w: 2, h: 2 },
              ],
            },
          ],
        },
      })
    )
    expect(card.defaultSizeId).toBe('a')
  })

  it('w 超过 8 列时夹到 8，0 修正为 1', () => {
    const [card] = manifestToCards(
      manifest({
        contributes: {
          cards: [
            {
              id: 'c',
              title: 'C',
              sizes: [{ id: 's', w: 12, h: 0 }],
            },
          ],
        },
      })
    )
    expect(card.sizes[0].w).toBe(8)
    expect(card.sizes[0].h).toBe(1)
  })

  it('没有档位的卡片被丢弃，其余保留', () => {
    const cards = manifestToCards(
      manifest({
        contributes: {
          cards: [
            { id: 'empty', title: '空', sizes: [] },
            { id: 'ok', title: '好', sizes: [{ id: 's', w: 1, h: 1 }] },
          ],
        },
      })
    )
    expect(cards.map((card) => card.cardId)).toEqual(['ok'])
  })

  it('缺 contributes 时返回空数组而不是抛错', () => {
    expect(manifestToCards(manifest({ contributes: undefined }))).toEqual([])
  })

  it('清单 window 声明映射成 CardSpec.window，按最小尺寸兜底', () => {
    const [card] = manifestToCards(
      manifest({
        contributes: {
          cards: [
            {
              id: 'c',
              title: 'C',
              sizes: [{ id: 's', w: 2, h: 2 }],
              window: { defaultWidth: 300, minWidth: 480, defaultHeight: 700 },
            },
          ],
        },
      })
    )
    expect(card.window).toEqual({ width: 480, height: 700, minWidth: 480, minHeight: 360 })
  })

  it('没声明 window 时不产出该字段', () => {
    const [card] = manifestToCards(manifest())
    expect(card.window).toBeUndefined()
  })

  it('缺 title 时用 cardId 顶上', () => {
    const [card] = manifestToCards(
      manifest({
        contributes: { cards: [{ id: 'only-id', title: '', sizes: [{ id: 's', w: 1, h: 1 }] }] },
      })
    )
    expect(card.title).toBe('only-id')
  })
})

describe('loadPluginCatalog', () => {
  it('没有内置插件时，非 Tauri 环境只留告警不留卡片', async () => {
    const catalog = await loadPluginCatalog()
    expect(catalog.cards).toEqual([])
    expect(catalog.warnings.length).toBeGreaterThan(0)
  })
})
