import { describe, expect, it, vi } from 'vitest'
import { createCountdownController } from './countdown-state.js'

function makeController(options = {}) {
  let current = options.now ?? 0
  let tick = null
  const notify = vi.fn(() => Promise.resolve(true))
  const storage = {
    get: vi.fn(() => Promise.resolve(options.saved)),
    set: vi.fn(() => Promise.resolve()),
  }

  const controller = createCountdownController({
    storage,
    notify,
    now: () => current,
    setTimer: (fn) => {
      tick = fn
      return 1
    },
    clearTimer: () => {
      tick = null
    },
    ...options,
  })

  return {
    controller,
    notify,
    storage,
    advance: (ms) => {
      current += ms
    },
    runTick: () => tick?.(),
  }
}

describe('createCountdownController', () => {
  it('deadline 已过但下一次 tick 未到时，暂停仍通知一次', () => {
    const env = makeController()
    env.controller.setDuration(1)
    env.controller.start()

    env.advance(60_000)
    env.controller.pause()
    env.controller.pause()
    env.runTick()

    expect(env.notify).toHaveBeenCalledTimes(1)
    expect(env.notify).toHaveBeenCalledWith({
      title: '倒计时结束',
      body: '1 分钟倒计时结束',
    })
    expect(env.controller.getState().remainingMs).toBe(0)
  })

  it('暂停后继续从剩余值计时，不跳回完整时长', () => {
    const env = makeController()
    env.controller.start()

    env.advance(10_000)
    env.controller.pause()
    expect(env.controller.getState().remainingMs).toBe(290_000)

    env.controller.start()
    expect(env.controller.getState().remainingMs).toBe(290_000)
    expect(env.controller.getState().running).toBe(true)
  })

  it('迟到的 storage 读取不覆盖用户已开始的倒计时', async () => {
    let resolveGet
    const get = vi.fn(() => new Promise((resolve) => { resolveGet = resolve }))
    const env = makeController({ saved: 10, get })
    env.storage.get.mockImplementation(get)

    const hydration = env.controller.hydrate()
    env.controller.start()
    resolveGet(10)
    await hydration

    expect(env.controller.getState().durationMinutes).toBe(5)
    expect(env.controller.getState().remainingMs).toBe(300_000)
    expect(env.controller.getState().running).toBe(true)
  })
})
