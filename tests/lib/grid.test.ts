import { describe, it, expect } from 'vitest'
import {
  clampX,
  columnWidth,
  resolveSize,
  toRenderItems,
  fromRenderItems,
  DEFAULT_GRID_COLS,
  MAX_GRID_COLS,
  MIN_GRID_COLS,
  normalizeCols,
  GRID_MARGIN,
  type CardSpec,
  type StoredItem,
} from '../../src/lib/grid'

const clock: CardSpec = {
  key: 'demo.clock',
  cardId: 'clock',
  title: '时钟',
  pluginId: 'demo',
  pluginName: '内置示例',
  defaultSizeId: 'medium',
  sizes: [
    { id: 'small', w: 1, h: 1 },
    { id: 'medium', w: 2, h: 2 },
    { id: 'large', w: 3, h: 3 },
  ],
}

// 入参必须是 GridLayout 根元素的宽度，与插件内部 (containerWidth - margin*(cols+1))/cols 同源
describe('columnWidth', () => {
  it('900 宽容器算出 103.5', () => {
    expect(columnWidth(900)).toBe(103.5)
  })

  it('1200 宽容器算出 141', () => {
    expect(columnWidth(1200)).toBe(141)
  })

  it('最小宽度 720 时算出 81', () => {
    expect(columnWidth(720)).toBe(81)
  })

  it('cols × colW + 全部间距 恰好等于容器宽', () => {
    const width = 900
    const colW = columnWidth(width)
    expect(DEFAULT_GRID_COLS * colW + (DEFAULT_GRID_COLS + 1) * GRID_MARGIN).toBeCloseTo(width, 6)
  })

  it('非默认列数与间距下同样自洽', () => {
    const width = 1000
    const cols = 3
    const marginPx = 12
    expect(cols * columnWidth(width, cols, marginPx) + (cols + 1) * marginPx).toBeCloseTo(width, 6)
  })

  it('按当前列数算列宽：900 宽 4 列是 215', () => {
    expect(columnWidth(900, 4)).toBe(215)
  })

  it('720 宽 12 列约 51px', () => {
    expect(columnWidth(720, 12)).toBeCloseTo(51.33, 2)
  })
})

describe('resolveSize', () => {
  it('给已知档位就返回该档位', () => {
    expect(resolveSize(clock, 'small')).toEqual({ id: 'small', w: 1, h: 1 })
  })

  it('档位被插件删掉时回落默认档', () => {
    expect(resolveSize(clock, 'gone')).toEqual({ id: 'medium', w: 2, h: 2 })
  })
})

describe('clampX', () => {
  it('放大档位后越界的 x 被收进网格', () => {
    expect(clampX(6, 3)).toBe(5)
  })

  it('本来就在范围内的坐标不动', () => {
    expect(clampX(2, 2)).toBe(2)
  })

  it('负坐标夹到 0', () => {
    expect(clampX(-4, 2)).toBe(0)
  })

  it('宽度超过列数时贴左而不是算出负坐标', () => {
    expect(clampX(3, 12)).toBe(0)
  })

  it('以当前列数为右边界', () => {
    expect(clampX(6, 3, 4)).toBe(1)
    expect(clampX(3, 12, 4)).toBe(0)
  })
})

describe('toRenderItems', () => {
  it('按 sizeId 查出像素格数', () => {
    const items: StoredItem[] = [{ i: 'inst_1', cardKey: 'demo.clock', sizeId: 'small', x: 0, y: 0 }]
    expect(toRenderItems(items, [clock])).toEqual([{ i: 'inst_1', x: 0, y: 0, w: 1, h: 1 }])
  })

  it('找不到卡片定义时按 1×1 渲染而不是崩掉', () => {
    const items: StoredItem[] = [{ i: 'inst_9', cardKey: 'demo.gone', sizeId: 'small', x: 2, y: 3 }]
    expect(toRenderItems(items, [clock])).toEqual([{ i: 'inst_9', x: 2, y: 3, w: 1, h: 1 }])
  })

  it('把宽度钳到当前列数', () => {
    const items: StoredItem[] = [{ i: 'x', cardKey: 'demo.clock', sizeId: 'large', x: 0, y: 0 }]
    expect(toRenderItems(items, [clock], 2)[0].w).toBe(2)
  })
})

describe('fromRenderItems', () => {
  it('保留卡片与档位，只更新坐标', () => {
    const items: StoredItem[] = [{ i: 'inst_1', cardKey: 'demo.clock', sizeId: 'small', x: 0, y: 0 }]
    const render = [{ i: 'inst_1', x: 4, y: 7, w: 1, h: 1 }]
    expect(fromRenderItems(render, items)).toEqual([
      { i: 'inst_1', cardKey: 'demo.clock', sizeId: 'small', x: 4, y: 7 },
    ])
  })

  it('渲染态里多出来的条目被忽略', () => {
    const items: StoredItem[] = [{ i: 'inst_1', cardKey: 'demo.clock', sizeId: 'small', x: 0, y: 0 }]
    const render = [
      { i: 'inst_1', x: 1, y: 1, w: 1, h: 1 },
      { i: 'inst_ghost', x: 2, y: 2, w: 1, h: 1 },
    ]
    expect(fromRenderItems(render, items)).toHaveLength(1)
  })
})

describe('normalizeCols', () => {
  it('非数字与缺失回落默认 8', () => {
    expect(normalizeCols(undefined)).toBe(DEFAULT_GRID_COLS)
    expect(normalizeCols('6')).toBe(8)
    expect(normalizeCols(Number.NaN)).toBe(8)
    expect(normalizeCols(Number.POSITIVE_INFINITY)).toBe(8)
  })

  it('四舍五入后钳在 4–12', () => {
    expect(normalizeCols(3)).toBe(MIN_GRID_COLS)
    expect(normalizeCols(3.6)).toBe(4)
    expect(normalizeCols(8.6)).toBe(9)
    expect(normalizeCols(13)).toBe(MAX_GRID_COLS)
    expect(normalizeCols(-1)).toBe(MIN_GRID_COLS)
  })
})
