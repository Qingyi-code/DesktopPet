import { clampDurationMinutes, formatCountdown } from './time.js'

const DEFAULT_MINUTES = 5

/** 倒计时的可测试状态机；Vue 组件只负责把 state 渲染出来并转发用户操作 */
export function createCountdownController({
  storage,
  notify,
  now = Date.now,
  setTimer = (fn, ms) => window.setInterval(fn, ms),
  clearTimer = (id) => window.clearInterval(id),
  onChange = () => {},
}) {
  let durationMinutes = DEFAULT_MINUTES
  let remainingMs = DEFAULT_MINUTES * 60_000
  let running = false
  let timer = 0
  let deadline = 0
  let finished = false
  let interacted = false

  const snapshot = () => ({
    durationMinutes,
    remainingMs,
    durationMs: durationMinutes * 60_000,
    running,
    display: formatCountdown(remainingMs),
  })

  const emit = () => onChange(snapshot())

  const stopTimer = () => {
    if (timer) {
      clearTimer(timer)
      timer = 0
    }
  }

  const finish = () => {
    if (finished) return
    finished = true
    stopTimer()
    running = false
    remainingMs = 0
    emit()
    notify({
      title: '倒计时结束',
      body: `${durationMinutes} 分钟倒计时结束`,
    }).catch(() => undefined)
  }

  const setDuration = (value) => {
    interacted = true
    finished = false
    stopTimer()
    running = false
    durationMinutes = clampDurationMinutes(value)
    remainingMs = durationMinutes * 60_000
    emit()
    return durationMinutes
  }

  const tick = () => {
    if (!running) return
    remainingMs = Math.max(0, deadline - now())
    if (remainingMs === 0) finish()
    else emit()
  }

  const start = () => {
    interacted = true
    if (running) return
    if (remainingMs === 0) {
      remainingMs = durationMinutes * 60_000
      finished = false
    }
    deadline = now() + remainingMs
    running = true
    timer = setTimer(tick, 31)
    emit()
  }

  const pause = () => {
    interacted = true
    if (!running) return
    remainingMs = Math.max(0, deadline - now())
    if (remainingMs === 0) {
      finish()
      return
    }
    stopTimer()
    running = false
    emit()
  }

  const reset = () => {
    interacted = true
    stopTimer()
    running = false
    finished = false
    remainingMs = durationMinutes * 60_000
    emit()
  }

  const hydrate = async () => {
    const saved = await storage.get('durationMinutes').catch(() => undefined)
    if (interacted) return
    durationMinutes = clampDurationMinutes(saved)
    remainingMs = durationMinutes * 60_000
    emit()
  }

  const dispose = () => stopTimer()

  emit()
  return {
    start,
    pause,
    reset,
    setDuration,
    hydrate,
    dispose,
    getState: snapshot,
  }
}
