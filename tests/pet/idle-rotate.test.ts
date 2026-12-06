import { afterEach, describe, it, expect, vi } from 'vitest'
import { createIdleRotate } from '../../src/pet/idle-rotate'

afterEach(() => {
  vi.useRealTimers()
})

describe('createIdleRotate', () => {
  it('每次只排一个定时器，reset 后重新计时', () => {
    vi.useFakeTimers()
    const nexts: string[] = []
    const rotate = createIdleRotate({
      sequence: ['idle', 'idle_b'],
      everyMs: [8000, 8000],
      random: () => 0.5,
      onNext: (s) => nexts.push(s),
    })
    rotate.start()
    rotate.reset()
    vi.advanceTimersByTime(8000)
    expect(nexts).toEqual(['idle_b'])
  })

  it('按区间取随机延迟，不是固定最小值', () => {
    vi.useFakeTimers()
    const nexts: string[] = []
    const rotate = createIdleRotate({
      sequence: ['idle', 'idle_b'],
      everyMs: [1000, 3000],
      random: () => 0.5,
      onNext: (s) => nexts.push(s),
    })
    rotate.start()
    vi.advanceTimersByTime(1999)
    expect(nexts).toEqual([])
    vi.advanceTimersByTime(1)
    expect(nexts).toEqual(['idle_b'])
  })

  it('stop 之后不再触发', () => {
    vi.useFakeTimers()
    const nexts: string[] = []
    const rotate = createIdleRotate({
      sequence: ['idle', 'idle_b'],
      everyMs: [1000, 1000],
      random: () => 0,
      onNext: (s) => nexts.push(s),
    })
    rotate.start()
    rotate.stop()
    vi.advanceTimersByTime(5000)
    expect(nexts).toEqual([])
  })

  it('一个状态时重复播同一个，不会越界', () => {
    vi.useFakeTimers()
    const nexts: string[] = []
    const rotate = createIdleRotate({
      sequence: ['idle'],
      everyMs: [1000, 1000],
      random: () => 0,
      onNext: (s) => nexts.push(s),
    })
    rotate.start()
    vi.advanceTimersByTime(2000)
    expect(nexts).toEqual(['idle', 'idle'])
  })
})
