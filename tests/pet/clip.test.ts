import { afterEach, describe, it, expect, vi } from 'vitest'
import { createGifClip, resolveClipSource } from '../../src/pet/clip'

afterEach(() => {
  vi.useRealTimers()
})

describe('createGifClip', () => {
  it('durationMs 到点只触发一次 onEnd，stop 后不再触发', () => {
    vi.useFakeTimers()
    const clip = createGifClip('/a.gif', 900)
    const onEnd = vi.fn()
    clip.onEnd(onEnd)
    clip.play()
    vi.advanceTimersByTime(900)
    vi.advanceTimersByTime(900)
    expect(onEnd).toHaveBeenCalledTimes(1)

    const b = createGifClip('/b.gif', 900)
    const onEndB = vi.fn()
    b.onEnd(onEndB)
    b.play()
    b.stop()
    vi.advanceTimersByTime(2000)
    expect(onEndB).not.toHaveBeenCalled()
  })

  it('连点不叠加定时器：一次 play 只留一个计时器', () => {
    vi.useFakeTimers()
    const clip = createGifClip('/a.gif', 900)
    const onEnd = vi.fn()
    clip.onEnd(onEnd)
    clip.play()
    clip.play()
    clip.play()
    vi.advanceTimersByTime(900)
    expect(onEnd).toHaveBeenCalledTimes(1)
  })

  it('onEnd 返回的解绑函数生效', () => {
    vi.useFakeTimers()
    const clip = createGifClip('/a.gif', 100)
    const onEnd = vi.fn()
    const off = clip.onEnd(onEnd)
    off()
    clip.play()
    vi.advanceTimersByTime(100)
    expect(onEnd).not.toHaveBeenCalled()
  })
})

describe('resolveClipSource', () => {
  it('命中返回 gif，未命中返回占位', () => {
    const available = new Map([['idle', 'blob:idle']])
    expect(resolveClipSource('idle', available)).toEqual({ kind: 'gif', src: 'blob:idle' })
    expect(resolveClipSource('drag', available)).toEqual({ kind: 'placeholder' })
  })
})
