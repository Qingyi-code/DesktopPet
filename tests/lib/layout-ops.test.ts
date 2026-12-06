import { describe, it, expect } from 'vitest'
import {
  applyUndo,
  beginRemove,
  findFirstFit,
  needsReflow,
  reflowItems,
  removeItem,
  insertItem,
  maxBottom,
  seedItems,
} from '../../src/lib/layout-ops'
import type { CardSpec } from '../../src/lib/grid'

const r = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })

describe('findFirstFit', () => {
  it('空网格落在左上角', () => {
    expect(findFirstFit([], { w: 2, h: 2 })).toEqual({ x: 0, y: 0 })
  })

  it('跳过左上角已有的 2×2', () => {
    expect(findFirstFit([r(0, 0, 2, 2)], { w: 2, h: 2 })).toEqual({ x: 2, y: 0 })
  })

  it('一整行占满后换到下一行', () => {
    const full = [r(0, 0, 8, 1)]
    expect(findFirstFit(full, { w: 2, h: 1 })).toEqual({ x: 0, y: 1 })
  })

  it('放不下时追加到最底部的下一行', () => {
    const stacked = [r(0, 0, 8, 3)]
    expect(findFirstFit(stacked, { w: 8, h: 2 })).toEqual({ x: 0, y: 3 })
  })

  it('宽度超过 8 列时夹到 8', () => {
    expect(findFirstFit([], { w: 12, h: 1 })).toEqual({ x: 0, y: 0 })
  })
})

describe('removeItem / insertItem', () => {
  const a = { i: 'a', cardKey: 'k', sizeId: 's', x: 0, y: 0 }
  const b = { i: 'b', cardKey: 'k', sizeId: 's', x: 1, y: 0 }

  it('删除只移除目标实例', () => {
    expect(removeItem([a, b], 'a')).toEqual([b])
  })

  it('撤销插回原位而不是追加到末尾', () => {
    expect(insertItem([b], a)).toEqual([a, b])
  })

  it('重复插入同一实例不会产生两份', () => {
    expect(insertItem([a, b], a)).toHaveLength(2)
  })
})

describe('beginRemove / applyUndo', () => {
  const a = { i: 'a', cardKey: 'k', sizeId: 's', x: 0, y: 0 }
  const b = { i: 'b', cardKey: 'k', sizeId: 's', x: 2, y: 0 }
  const c = { i: 'c', cardKey: 'k', sizeId: 's', x: 0, y: 2 }

  it('删除时把整份布局存进快照', () => {
    const { items, undo } = beginRemove([a, b, c], 'b')
    expect(items).toEqual([a, c])
    expect(undo?.snapshot).toEqual([a, b, c])
    expect(undo?.removedId).toBe('b')
  })

  it('删除不存在的实例不产生撤销状态', () => {
    const { items, undo } = beginRemove([a], 'zzz')
    expect(items).toEqual([a])
    expect(undo).toBeNull()
  })

  it('撤销还原整份快照，邻居被 compact 上移的坐标也一起回来', () => {
    const { undo } = beginRemove([a, b, c], 'b')
    expect(applyUndo(undo)).toEqual([a, b, c])
  })

  it('没有撤销状态时返回空数组', () => {
    expect(applyUndo(null)).toEqual([])
  })
})

describe('maxBottom', () => {
  it('返回所有卡片占据的最低行', () => {
    const cards: CardSpec[] = [
      {
        key: 'k',
        cardId: 'k',
        title: 'K',
        pluginId: 'p',
        pluginName: 'P',
        defaultSizeId: 's',
        sizes: [{ id: 's', w: 2, h: 3 }],
      },
    ]
    const items = [
      { i: 'a', cardKey: 'k', sizeId: 's', x: 0, y: 0 },
      { i: 'b', cardKey: 'k', sizeId: 's', x: 2, y: 4 },
    ]
    expect(maxBottom(items, cards)).toBe(7)
  })
})

describe('seedItems', () => {
  const cards: CardSpec[] = [
    {
      key: 'a',
      cardId: 'a',
      title: 'A',
      pluginId: 'p',
      pluginName: 'P',
      defaultSizeId: 's',
      sizes: [{ id: 's', w: 2, h: 2 }],
    },
    {
      key: 'b',
      cardId: 'b',
      title: 'B',
      pluginId: 'p',
      pluginName: 'P',
      defaultSizeId: 's',
      sizes: [{ id: 's', w: 2, h: 1 }],
    },
    {
      key: 'c',
      cardId: 'c',
      title: 'C',
      pluginId: 'p',
      pluginName: 'P',
      defaultSizeId: 's',
      sizes: [{ id: 's', w: 1, h: 1 }],
    },
  ]

  it('每个卡片一张，id 唯一且互不重叠', () => {
    const items = seedItems(cards)
    expect(items).toHaveLength(3)
    expect(new Set(items.map((i) => i.i)).size).toBe(3)

    const rects = items.map((i) => {
      const spec = cards.find((c) => c.key === i.cardKey)!.sizes[0]
      return { x: i.x, y: i.y, w: spec.w, h: spec.h }
    })
    for (let a = 0; a < rects.length; a++) {
      for (let b = a + 1; b < rects.length; b++) {
        const p = rects[a]
        const q = rects[b]
        const overlap = p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h
        expect(overlap).toBe(false)
      }
    }
  })

  it('空卡片目录产出空布局', () => {
    expect(seedItems([])).toEqual([])
  })

  it('按给定列数播种：4 列时第 3 张 2 宽卡换行', () => {
    const wide = [spec('a', 2, 2), spec('b', 2, 2), spec('c', 2, 2)]
    expect(seedItems(wide, 4).map((i) => [i.i, i.x, i.y])).toEqual([
      ['inst_seed_0', 0, 0],
      ['inst_seed_1', 2, 0],
      ['inst_seed_2', 0, 2],
    ])
  })
})

const spec = (key: string, w: number, h: number): CardSpec => ({
  key,
  cardId: key,
  title: key,
  pluginId: 'p',
  pluginName: 'P',
  defaultSizeId: 's',
  sizes: [{ id: 's', w, h }],
})

describe('needsReflow', () => {
  const cards = [spec('a', 2, 2)]

  it('刚好贴右边不算越界', () => {
    expect(needsReflow([{ i: 'a', cardKey: 'a', sizeId: 's', x: 6, y: 0 }], cards, 8)).toBe(false)
  })

  it('x + w 超过列数即要重排', () => {
    expect(needsReflow([{ i: 'a', cardKey: 'a', sizeId: 's', x: 7, y: 0 }], cards, 8)).toBe(true)
    expect(needsReflow([{ i: 'a', cardKey: 'a', sizeId: 's', x: 11, y: 0 }], cards, 8)).toBe(true)
  })

  it('插件已删除的 1×1 卡也要查越界', () => {
    expect(needsReflow([{ i: 'g', cardKey: 'gone', sizeId: 's', x: 8, y: 0 }], cards, 8)).toBe(true)
  })

  it('两张卡互相重叠也要重排', () => {
    const pair = [spec('a', 2, 2), spec('b', 2, 2)]
    expect(
      needsReflow(
        [
          { i: 'a', cardKey: 'a', sizeId: 's', x: 0, y: 0 },
          { i: 'b', cardKey: 'b', sizeId: 's', x: 1, y: 1 },
        ],
        pair,
        8
      )
    ).toBe(true)
  })
})

describe('reflowItems', () => {
  it('按阅读顺序重装成新列数', () => {
    const cards = [spec('a', 2, 2), spec('b', 2, 2), spec('c', 1, 1)]
    const items = [
      { i: 'a', cardKey: 'a', sizeId: 's', x: 6, y: 0 },
      { i: 'b', cardKey: 'b', sizeId: 's', x: 8, y: 2 },
      { i: 'c', cardKey: 'c', sizeId: 's', x: 0, y: 5 },
    ]
    expect(reflowItems(items, cards, 4)).toEqual([
      { i: 'a', cardKey: 'a', sizeId: 's', x: 0, y: 0 },
      { i: 'b', cardKey: 'b', sizeId: 's', x: 2, y: 0 },
      { i: 'c', cardKey: 'c', sizeId: 's', x: 0, y: 2 },
    ])
  })

  it('4 列下 3 宽卡仍合法且互不重叠', () => {
    const cards = [spec('a', 3, 3), spec('b', 3, 3), spec('c', 2, 2)]
    const items = [
      { i: 'a', cardKey: 'a', sizeId: 's', x: 5, y: 0 },
      { i: 'b', cardKey: 'b', sizeId: 's', x: 5, y: 3 },
      { i: 'c', cardKey: 'c', sizeId: 's', x: 0, y: 9 },
    ]
    const next = reflowItems(items, cards, 4)

    expect(next).toHaveLength(3)
    expect(next.map((i) => i.i)).toEqual(['a', 'b', 'c'])
    expect(next.every((i) => i.x >= 0 && i.y >= 0)).toBe(true)

    const rects = next.map((i) => {
      const had = cards.find((c) => c.key === i.cardKey)!
      return { x: i.x, y: i.y, w: Math.min(had.sizes[0].w, 4), h: had.sizes[0].h }
    })
    for (const rect of rects) expect(rect.x + rect.w).toBeLessThanOrEqual(4)
    for (let a = 0; a < rects.length; a++) {
      for (let b = a + 1; b < rects.length; b++) {
        const p = rects[a]
        const q = rects[b]
        expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h).toBe(false)
      }
    }
  })

  it('不修改入参', () => {
    const cards = [spec('a', 2, 2)]
    const items = [{ i: 'a', cardKey: 'a', sizeId: 's', x: 6, y: 0 }]
    reflowItems(items, cards, 4)
    expect(items[0]).toEqual({ i: 'a', cardKey: 'a', sizeId: 's', x: 6, y: 0 })
  })

  it('查不到清单的卡片保持原位，已知卡片绕开它', () => {
    const cards = [spec('a', 2, 2)]
    const items = [
      { i: 'a', cardKey: 'a', sizeId: 's', x: 5, y: 0 },
      { i: 'orphan', cardKey: 'gone', sizeId: 's', x: 2, y: 0 },
    ]
    const next = reflowItems(items, cards, 4)
    expect(next.find((i) => i.i === 'orphan')).toMatchObject({ x: 2, y: 0 })
    expect(next.find((i) => i.i === 'a')).toMatchObject({ x: 0, y: 0 })
  })
})
