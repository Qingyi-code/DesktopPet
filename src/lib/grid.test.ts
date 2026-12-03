import { describe, it, expect } from 'vitest'
import {
  columnWidth,
  resolveSize,
  toRenderItems,
  fromRenderItems,
  GRID_MARGIN,
  type CardSpec,
  type StoredItem,
} from './grid'

const clock: CardSpec = {
  key: 'demo.clock',
  title: '时钟',
  defaultSizeId: 'medium',
  sizes: [
    { id: 'small', w: 1, h: 1 },
    { id: 'medium', w: 2, h: 2 },
    { id: 'large', w: 3, h: 3 },
  ],
}

// 面板宽度减去左右各一个外边距，才是网格可用宽度
const gridWidthOf = (panelWidth: number) => panelWidth - GRID_MARGIN * 2

describe('columnWidth', () => {
  it('900 宽面板算出 103.5', () => {
    expect(columnWidth(gridWidthOf(900))).toBe(103.5)
  })

  it('1200 宽面板算出 141', () => {
    expect(columnWidth(gridWidthOf(1200))).toBe(141)
  })

  it('最小宽度 720 时算出 81', () => {
    expect(columnWidth(gridWidthOf(720))).toBe(81)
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

describe('toRenderItems', () => {
  it('按 sizeId 查出像素格数', () => {
    const items: StoredItem[] = [{ i: 'inst_1', cardKey: 'demo.clock', sizeId: 'small', x: 0, y: 0 }]
    expect(toRenderItems(items, [clock])).toEqual([{ i: 'inst_1', x: 0, y: 0, w: 1, h: 1 }])
  })

  it('找不到卡片定义时按 1×1 渲染而不是崩掉', () => {
    const items: StoredItem[] = [{ i: 'inst_9', cardKey: 'demo.gone', sizeId: 'small', x: 2, y: 3 }]
    expect(toRenderItems(items, [clock])).toEqual([{ i: 'inst_9', x: 2, y: 3, w: 1, h: 1 }])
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
