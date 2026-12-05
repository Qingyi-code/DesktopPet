/** 毫秒 → mm:ss.cc；负数按 0 处理，小数向下取整 */
export function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(ms))
  const minutes = Math.floor(total / 60000)
  const seconds = Math.floor((total % 60000) / 1000)
  const hundredths = Math.floor((total % 1000) / 10)
  const pad = (value) => String(value).padStart(2, '0')
  return `${pad(minutes)}:${pad(seconds)}.${pad(hundredths)}`
}

/** 毫秒 → mm:ss；负数按 0 处理，小数向下取整，分钟不封顶 */
export function formatCountdown(ms) {
  const total = Math.max(0, Math.floor(ms))
  const minutes = Math.floor(total / 60000)
  const seconds = Math.floor((total % 60000) / 1000)
  const pad = (value) => String(value).padStart(2, '0')
  return `${pad(minutes)}:${pad(seconds)}`
}

/** 只接受有限整数，钳到 1–99；其他值回落到 5 */
export function clampDurationMinutes(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) {
    return 5
  }
  return Math.min(99, Math.max(1, value))
}
