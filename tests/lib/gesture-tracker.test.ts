import { describe, it, expect } from 'vitest'
import { GestureTracker } from '../../src/lib/gesture-tracker'

const p = (x: number, y: number, pointerId = 1) => ({ x, y, pointerId })

describe('GestureTracker', () => {
  it('移动超过阈值时发出一次 drag 信号', () => {
    const t = new GestureTracker()
    t.start(p(10, 10))
    expect(t.move(p(20, 10))).toBe('drag')
    expect(t.move(p(30, 10))).toBe('none')
  })

  it('拖动后松开不再触发点击', () => {
    const t = new GestureTracker()
    t.start(p(10, 10))
    t.move(p(40, 10))
    expect(t.end(p(40, 10))).toBe('none')
  })

  it('未超过阈值松开是点击', () => {
    const t = new GestureTracker()
    t.start(p(10, 10))
    expect(t.move(p(11, 11))).toBe('none')
    expect(t.end(p(12, 12))).toBe('click')
  })

  it('没有按下时 move 与 end 都无信号', () => {
    const t = new GestureTracker()
    expect(t.move(p(10, 10))).toBe('none')
    expect(t.end(p(10, 10))).toBe('none')
  })

  it('pointerId 不匹配时松开视为取消', () => {
    const t = new GestureTracker()
    t.start(p(10, 10))
    expect(t.end(p(10, 10, 2))).toBe('cancel')
  })

  it('cancel 之后再松开不再产生信号', () => {
    const t = new GestureTracker()
    t.start(p(10, 10))
    t.cancel()
    expect(t.end(p(10, 10))).toBe('none')
  })
})
