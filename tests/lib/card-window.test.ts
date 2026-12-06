import { describe, expect, it } from 'vitest'
import {
  canOpenCardWindow,
  cardWindowLabel,
  instanceIdFromLabel,
  resolveCardState,
  resolveCardWindowSize,
} from '../../src/lib/card-window'
import type { CardSpec } from '../../src/lib/grid'

function card(overrides: Partial<CardSpec> = {}): CardSpec {
  return {
    key: 'builtin.focus:pomodoro',
    cardId: 'pomodoro',
    title: '番茄钟',
    pluginId: 'builtin.focus',
    pluginName: '专注',
    defaultSizeId: 'small',
    sizes: [{ id: 'small', w: 2, h: 2 }],
    ...overrides,
  }
}

describe('cardWindowLabel', () => {
  it('用 card-<instanceId> 往返', () => {
    expect(cardWindowLabel('inst_1')).toBe('card-inst_1')
    expect(instanceIdFromLabel('card-inst_1')).toBe('inst_1')
  })

  it('不是组件窗口的 label 返回 null', () => {
    expect(instanceIdFromLabel('panel')).toBeNull()
    expect(instanceIdFromLabel('pet')).toBeNull()
    expect(instanceIdFromLabel('card-')).toBeNull()
  })
})

describe('resolveCardWindowSize', () => {
  it('卡片没声明时用 640×480 / 480×360', () => {
    expect(resolveCardWindowSize(null)).toEqual({
      width: 640,
      height: 480,
      minWidth: 480,
      minHeight: 360,
    })
  })

  it('清单把最小尺寸写得比默认大时，默认跟着抬上去', () => {
    expect(
      resolveCardWindowSize(
        card({ window: { width: 300, height: 200, minWidth: 480, minHeight: 360 } })
      )
    ).toEqual({ width: 480, height: 360, minWidth: 480, minHeight: 360 })
  })
})

describe('canOpenCardWindow', () => {
  it('第 9 个窗口被拒绝', () => {
    expect(canOpenCardWindow(7)).toBe(true)
    expect(canOpenCardWindow(8)).toBe(false)
  })
})

describe('resolveCardState', () => {
  it('加载失败优先于已开窗：用户要能看到重试', () => {
    expect(resolveCardState({ expanded: true, moduleStatus: 'failed' })).toBe('failed')
  })

  it('其余三种组合', () => {
    expect(resolveCardState({ expanded: true, moduleStatus: 'ok' })).toBe('expanded')
    expect(resolveCardState({ expanded: false, moduleStatus: 'ok' })).toBe('normal')
    expect(resolveCardState({ expanded: false, moduleStatus: 'no-code' })).toBe('normal')
  })
})
