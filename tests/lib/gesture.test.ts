import { describe, it, expect } from 'vitest'
import { classifyPointerGesture } from '../../src/lib/gesture'

const p = (x: number, y: number) => ({ x, y, pointerId: 1 })

describe('classifyPointerGesture', () => {
  it('原地按下抬起是点击', () => {
    expect(classifyPointerGesture(p(10, 10), p(10, 10))).toBe('click')
  })

  it('位移 3px 仍算点击（手抖不该把窗口拖走）', () => {
    expect(classifyPointerGesture(p(10, 10), p(13, 10))).toBe('click')
  })

  it('位移恰好等于阈值算点击，超过才算拖拽', () => {
    expect(classifyPointerGesture(p(10, 10), p(14, 10))).toBe('click')
    expect(classifyPointerGesture(p(10, 10), p(15, 10))).toBe('drag')
  })

  it('斜向位移按欧氏距离判定', () => {
    expect(classifyPointerGesture(p(10, 10), p(13, 13))).toBe('drag')
  })

  it('负方向位移同样算拖拽', () => {
    expect(classifyPointerGesture(p(10, 10), p(0, 0))).toBe('drag')
  })

  it('pointerId 不一致视为取消', () => {
    expect(
      classifyPointerGesture(
        { x: 10, y: 10, pointerId: 1 },
        { x: 10, y: 10, pointerId: 2 }
      )
    ).toBe('cancel')
  })
})
