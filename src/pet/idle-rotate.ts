type TimerHandle = ReturnType<typeof setTimeout>

export interface IdleRotateOptions {
  sequence: string[]
  everyMs: [number, number]
  random?: () => number
  setTimeoutFn?: (handler: () => void, ms: number) => TimerHandle
  clearTimeoutFn?: (handle: TimerHandle) => void
  onNext: (stateId: string) => void
}

export interface IdleRotate {
  start(): void
  stop(): void
  reset(): void
}

/**
 * 序列第一个状态通常就是当前 idle，首次轮换从第二个开始，
 * 否则定时器一到点会“切”成本来就在播的状态。
 */
export function createIdleRotate(opts: IdleRotateOptions): IdleRotate {
  const setT = opts.setTimeoutFn ?? ((handler, ms) => setTimeout(handler, ms))
  const clearT = opts.clearTimeoutFn ?? ((handle) => clearTimeout(handle))
  let timer: TimerHandle | null = null
  let running = false
  let index = opts.sequence.length > 1 ? 1 : 0

  const clear = (): void => {
    if (timer !== null) clearT(timer)
    timer = null
  }

  const schedule = (): void => {
    if (!running || opts.sequence.length === 0) return
    clear()
    const [a, b] = opts.everyMs
    const low = Math.min(a, b)
    const high = Math.max(a, b)
    const factor = Math.min(1, Math.max(0, opts.random?.() ?? 0))
    const delay = Math.max(1, Math.round(low + (high - low) * factor))
    timer = setT(tick, delay)
  }

  const tick = (): void => {
    timer = null
    if (!running || opts.sequence.length === 0) return
    const stateId = opts.sequence[index]
    index = (index + 1) % opts.sequence.length
    opts.onNext(stateId)
    schedule()
  }

  return {
    start() {
      if (running) return
      running = true
      schedule()
    },

    stop() {
      running = false
      clear()
    },

    reset() {
      running = true
      schedule()
    },
  }
}
