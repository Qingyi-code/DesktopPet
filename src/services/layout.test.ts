import { describe, it, expect } from 'vitest'
import { parseLayout, parseLayoutDetailed } from './layout'

describe('parseLayout', () => {
  it('读不到文件时返回空布局', () => {
    expect(parseLayout(null)).toEqual({ version: 1, items: [] })
  })

  it('空字符串也回落空布局', () => {
    expect(parseLayout('')).toEqual({ version: 1, items: [] })
  })

  it('非法 JSON 回落空布局而不是抛错', () => {
    expect(parseLayout('{ oops')).toEqual({ version: 1, items: [] })
  })

  it('缺 items 字段时回落空布局', () => {
    expect(parseLayout('{"version":1}')).toEqual({ version: 1, items: [] })
  })

  it('items 不是数组时回落空布局', () => {
    expect(parseLayout('{"version":1,"items":{}}')).toEqual({ version: 1, items: [] })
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
