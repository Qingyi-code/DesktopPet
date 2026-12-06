import { describe, expect, it } from 'vitest'
import { FOCUS_SECONDS, formatRemaining } from '../../plugins/com.desktoppet.pomodoro/index.js'

describe('番茄钟插件', () => {
  it('把剩余秒数格式化成 MM:SS', () => {
    expect(formatRemaining(1500)).toBe('25:00')
    expect(formatRemaining(65)).toBe('01:05')
    expect(formatRemaining(0)).toBe('00:00')
  })

  it('负数按 0 处理，不出现 -1:00', () => {
    expect(formatRemaining(-3)).toBe('00:00')
  })

  it('专注时长是 25 分钟', () => {
    expect(FOCUS_SECONDS).toBe(1500)
  })
})
