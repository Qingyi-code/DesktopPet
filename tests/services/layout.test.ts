import { describe, it, expect } from 'vitest'
import { parseLayout, parseLayoutDetailed, pruneWindows } from '../../src/services/layout'

describe('parseLayout', () => {
  it('读不到文件时返回空布局', () => {
    expect(parseLayout(null)).toEqual({ version: 1, items: [], windows: {} })
  })

  it('空字符串也回落空布局', () => {
    expect(parseLayout('')).toEqual({ version: 1, items: [], windows: {} })
  })

  it('非法 JSON 回落空布局而不是抛错', () => {
    expect(parseLayout('{ oops')).toEqual({ version: 1, items: [], windows: {} })
  })

  it('缺 items 字段时回落空布局', () => {
    expect(parseLayout('{"version":1}')).toEqual({ version: 1, items: [], windows: {} })
  })

  it('items 不是数组时回落空布局', () => {
    expect(parseLayout('{"version":1,"items":{}}')).toEqual({ version: 1, items: [], windows: {} })
  })

  it('丢掉字段残缺的条目，保留合法条目', () => {
    const raw = JSON.stringify({
      version: 1,
      items: [
        { i: 'a', cardKey: 'k', sizeId: 's', x: 0, y: 0 },
        { i: 'b', x: 1 },
      ],
    })
    const parsed = parseLayout(raw)
    expect(parsed.items).toHaveLength(1)
    expect(parsed.items[0].i).toBe('a')
  })

  it('把负坐标夹成 0', () => {
    const raw = JSON.stringify({
      version: 1,
      items: [{ i: 'a', cardKey: 'k', sizeId: 's', x: -3, y: -1 }],
    })
    expect(parseLayout(raw).items[0]).toEqual({ i: 'a', cardKey: 'k', sizeId: 's', x: 0, y: 0 })
  })
})

describe('parseLayoutDetailed', () => {
  it('文件不存在不算损坏', () => {
    expect(parseLayoutDetailed(null).corrupt).toBe(false)
  })

  it('JSON 语法错算损坏，要触发备份', () => {
    expect(parseLayoutDetailed('{ oops').corrupt).toBe(true)
  })

  it('结构不符算损坏', () => {
    expect(parseLayoutDetailed('{"version":1}').corrupt).toBe(true)
  })

  it('版本号不认识算损坏，不能按 v1 硬读', () => {
    expect(parseLayoutDetailed('{"version":2,"items":[]}').corrupt).toBe(true)
  })

  it('条目残缺不算损坏，只跳过该条', () => {
    const raw = JSON.stringify({ version: 1, items: [{ i: 'b', x: 1 }] })
    const result = parseLayoutDetailed(raw)
    expect(result.corrupt).toBe(false)
    expect(result.layout.items).toHaveLength(0)
  })
})

describe('windows 段', () => {
  it('windows 段损坏只丢该段，不算整份损坏', () => {
    const raw = JSON.stringify({ version: 1, items: [], windows: 'nope' })
    const result = parseLayoutDetailed(raw)
    expect(result.corrupt).toBe(false)
    expect(result.layout.windows).toEqual({})
  })

  it('丢掉宽高非正数的窗口条目，保留合法的', () => {
    const raw = JSON.stringify({
      version: 1,
      items: [],
      windows: {
        a: { x: 10, y: 20, width: 640, height: 480 },
        b: { width: 0, height: 480 },
      },
    })
    expect(parseLayout(raw).windows).toEqual({ a: { x: 10, y: 20, width: 640, height: 480 } })
  })

  it('pruneWindows 清掉已不存在的实例', () => {
    const items = [{ i: 'a', cardKey: 'k', sizeId: 's', x: 0, y: 0 }]
    const windows = { a: { width: 640, height: 480 }, gone: { width: 640, height: 480 } }
    expect(Object.keys(pruneWindows(items, windows))).toEqual(['a'])
  })
})
