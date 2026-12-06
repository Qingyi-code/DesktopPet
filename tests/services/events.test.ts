import { describe, it, expect, vi } from 'vitest'
import { createEventBus } from '../../src/services/events'

describe('createEventBus', () => {
  it('同一 channel 的订阅者都收到，取消后不再收到', () => {
    const bus = createEventBus()
    const seen: unknown[] = []
    const off = bus.on('tick', (p) => seen.push(p))
    bus.emit('tick', 1)
    off()
    bus.emit('tick', 2)
    expect(seen).toEqual([1])
  })

  it('订阅者抛错不影响其他订阅者', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const bus = createEventBus()
    const seen: number[] = []
    bus.on('x', () => {
      throw new Error('boom')
    })
    bus.on('x', (p) => seen.push(p as number))
    bus.emit('x', 7)
    expect(seen).toEqual([7])
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })

  it('不同 channel 互不串', () => {
    const bus = createEventBus()
    const a: unknown[] = []
    const b: unknown[] = []
    bus.on('a', (p) => a.push(p))
    bus.on('b', (p) => b.push(p))
    bus.emit('a', 1)
    expect(a).toEqual([1])
    expect(b).toEqual([])
  })

  it('off 只移除指定回调', () => {
    const bus = createEventBus()
    const first = vi.fn()
    const second = vi.fn()
    bus.on('x', first)
    bus.on('x', second)
    bus.off('x', first)
    bus.emit('x', 1)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })
})
