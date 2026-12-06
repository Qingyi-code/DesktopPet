import { afterEach, describe, it, expect, vi } from 'vitest'
import { PetAnimator } from '../../src/pet/animator'
import { createGifClip, createPlaceholderClip } from '../../src/pet/clip'
import { parseStateConfig } from '../../src/pet/state-machine'

afterEach(() => {
  vi.useRealTimers()
})

const config = parseStateConfig({
  initial: 'idle',
  states: {
    idle: { clip: 'idle', loop: true, priority: 0, interruptible: true },
    drag: { clip: 'drag', loop: true, priority: 3, interruptible: false },
    happy: {
      clip: 'happy',
      loop: false,
      priority: 2,
      next: 'idle',
      interruptible: true,
      durationMs: 500,
    },
  },
  rules: [
    { from: 'idle', trigger: 'drag_start', to: 'drag' },
    { from: 'drag', trigger: 'drag_end', to: 'idle' },
  ],
}).config

const clips = () =>
  new Map([
    ['idle', createGifClip('/idle.gif')],
    ['drag', createGifClip('/drag.gif')],
    ['happy', createGifClip('/happy.gif', 500)],
  ])

describe('PetAnimator', () => {
  it('不可打断状态期间的 click 被丢弃', () => {
    const onState = vi.fn()
    const a = new PetAnimator(config, clips(), onState)
    a.start()
    a.send('drag_start')
    a.request('happy')
    expect(onState).toHaveBeenLastCalledWith('drag')
    expect(onState).not.toHaveBeenCalledWith('happy')
  })

  it('重复 request 同一状态不重播（drag 不可打断）', () => {
    const onState = vi.fn()
    const a = new PetAnimator(config, clips(), onState)
    a.start()
    a.send('drag_start')
    a.request('drag')
    expect(onState.mock.calls.filter(([id]) => id === 'drag').length).toBe(1)
  })

  it('拖拽中的 click 被丢弃，不叠加播放', () => {
    const onState = vi.fn()
    const a = new PetAnimator(config, clips(), onState)
    a.start()
    a.send('drag_start')
    a.send('click')
    expect(onState).toHaveBeenLastCalledWith('drag')
    expect(onState).not.toHaveBeenCalledWith('click')
  })

  it('缺失 clip 的状态回落 idle 并计 warning', () => {
    const a = new PetAnimator(config, new Map([['idle', createGifClip('/idle.gif')]]), () => {})
    a.start()
    a.play('happy')
    expect(a.warnings).toBe(1)
  })

  it('配置里的 drag_end 能把 drag 带回 idle', () => {
    const onState = vi.fn()
    const a = new PetAnimator(config, clips(), onState)
    a.start()
    a.send('drag_start')
    a.send('drag_end')
    expect(onState).toHaveBeenLastCalledWith('idle')
  })

  it('未知 trigger 不切状态', () => {
    const onState = vi.fn()
    const a = new PetAnimator(config, clips(), onState)
    a.start()
    a.send('nope')
    expect(onState).toHaveBeenCalledTimes(1)
  })

  it('非循环状态用占位 clip 时仍按 durationMs 结束', () => {
    vi.useFakeTimers()
    const onState = vi.fn()
    const a = new PetAnimator(
      config,
      new Map([
        ['idle', createGifClip('/idle.gif')],
        ['happy', createPlaceholderClip('happy')],
      ]),
      onState
    )
    a.start()
    a.play('happy')
    vi.advanceTimersByTime(500)
    expect(onState).toHaveBeenLastCalledWith('idle')
  })
})
