import { describe, expect, it } from 'vitest'
import { clampDurationMinutes, formatCountdown, formatElapsed } from './time.js'

describe('formatElapsed', () => {
  it('补零成 mm:ss.cc', () => {
    expect(formatElapsed(0)).toBe('00:00.00')
    expect(formatElapsed(1234)).toBe('00:01.23')
    expect(formatElapsed(61050)).toBe('01:01.05')
  })

  it('负数是 0，小数向下取整', () => {
    expect(formatElapsed(-5)).toBe('00:00.00')
    expect(formatElapsed(999.9)).toBe('00:00.99')
  })

  it('超过一小时只进位到分钟', () => {
    expect(formatElapsed(3600000)).toBe('60:00.00')
  })
})

describe('formatCountdown', () => {
  it('补零成 MM:SS，负数按 0，小数向下取整', () => {
    expect(formatCountdown(0)).toBe('00:00')
    expect(formatCountdown(61050)).toBe('01:01')
    expect(formatCountdown(-5)).toBe('00:00')
    expect(formatCountdown(999.9)).toBe('00:00')
  })

  it('分钟超过两位时继续进位，不截断', () => {
    expect(formatCountdown(100 * 60 * 1000)).toBe('100:00')
  })
})

describe('clampDurationMinutes', () => {
  it('合法整数钳到 1-99', () => {
    expect(clampDurationMinutes(1)).toBe(1)
    expect(clampDurationMinutes(0)).toBe(1)
    expect(clampDurationMinutes(-3)).toBe(1)
    expect(clampDurationMinutes(99)).toBe(99)
    expect(clampDurationMinutes(100)).toBe(99)
  })

  it('非整数、非数字、缺失值回落到 5', () => {
    expect(clampDurationMinutes(5.5)).toBe(5)
    expect(clampDurationMinutes('10')).toBe(5)
    expect(clampDurationMinutes('')).toBe(5)
    expect(clampDurationMinutes(undefined)).toBe(5)
    expect(clampDurationMinutes(null)).toBe(5)
  })
})
