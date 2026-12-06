import { describe, it, expect } from 'vitest'
import { clampIdleRange, clampScale, petWindowSize } from '../../src/lib/pet-settings'

describe('clampIdleRange', () => {
  it('交换倒置并夹到 1s–60s', () => {
    expect(clampIdleRange([15000, 8000])).toEqual([8000, 15000])
    expect(clampIdleRange([10, 90000])).toEqual([1000, 60000])
  })

  it('正常区间原样返回', () => {
    expect(clampIdleRange([8000, 15000])).toEqual([8000, 15000])
  })
})

describe('clampScale', () => {
  it('夹到 0.5–2 且非数字回落 1', () => {
    expect(clampScale(0.2)).toBe(0.5)
    expect(clampScale(9)).toBe(2)
    expect(clampScale(Number.NaN)).toBe(1)
  })
})

describe('petWindowSize', () => {
  it('按 240 基准随缩放变化，非法值回落默认', () => {
    expect(petWindowSize(1)).toBe(240)
    expect(petWindowSize(0.5)).toBe(120)
    expect(petWindowSize(2)).toBe(480)
    expect(petWindowSize(Number.NaN)).toBe(240)
  })
})
