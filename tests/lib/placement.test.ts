import { describe, it, expect } from 'vitest'
import { PANEL_DEFAULT_SIZE, placePanelBeside, resolvePanelSize } from '../../src/lib/placement'

const screen = { x: 0, y: 0, width: 1920, height: 1080 }
const panel = { width: 900, height: 640 }
const petAt = (x: number, y: number) => ({ x, y, width: 240, height: 240 })

describe('placePanelBeside', () => {
  it('右侧空间足够时贴在宠物右边', () => {
    expect(placePanelBeside(petAt(100, 100), panel, screen)).toEqual({ x: 348, y: 100 })
  })

  it('右侧放不下时翻到左边', () => {
    expect(placePanelBeside(petAt(1600, 100), panel, screen)).toEqual({ x: 692, y: 100 })
  })

  it('左右都放不下时贴右边界收进去', () => {
    expect(placePanelBeside(petAt(900, 100), panel, screen).x).toBe(1020)
  })

  it('下方放不下时向上收进边界内', () => {
    expect(placePanelBeside(petAt(100, 900), panel, screen).y).toBe(440)
  })

  it('副显示器的负坐标工作区里结果落在该显示器内', () => {
    const second = { x: -1920, y: 0, width: 1920, height: 1080 }
    const pos = placePanelBeside({ x: -1800, y: 100, width: 240, height: 240 }, panel, second)
    expect(pos.x).toBeGreaterThanOrEqual(-1920)
    expect(pos.x + panel.width).toBeLessThanOrEqual(0)
  })
})

describe('resolvePanelSize', () => {
  it('读到实际尺寸就按实际尺寸定位', () => {
    expect(resolvePanelSize({ width: 1200, height: 800 })).toEqual({ width: 1200, height: 800 })
  })

  it('读不到尺寸时回落到默认尺寸', () => {
    expect(resolvePanelSize(null)).toEqual(PANEL_DEFAULT_SIZE)
  })

  it('读到零尺寸时同样回落', () => {
    expect(resolvePanelSize({ width: 0, height: 0 })).toEqual(PANEL_DEFAULT_SIZE)
  })
})
