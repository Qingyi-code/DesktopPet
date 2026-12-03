import { classifyPointerGesture } from './gesture'
import type { Point } from './gesture'

export type GesturePoint = Point & { pointerId: number }
export type DragSignal = 'none' | 'drag'
export type EndSignal = 'none' | 'click' | 'cancel'

/**
 * 把按下/移动/松开三个指针事件收敛成两个语义信号。
 *
 * 拖拽必须在按键仍按下时启动原生窗口拖动，所以 `drag` 由 `move()` 发出、
 * 且整个手势只发一次；`end()` 在拖动过的手势上返回 `none`，避免松手时误弹面板。
 */
export class GestureTracker {
  private down: GesturePoint | null = null
  private dragging = false
  private readonly thresholdPx: number

  constructor(thresholdPx = 4) {
    this.thresholdPx = thresholdPx
  }

  start(p: GesturePoint): void {
    this.down = { x: p.x, y: p.y, pointerId: p.pointerId }
    this.dragging = false
  }

  move(p: GesturePoint): DragSignal {
    if (!this.down || this.dragging) return 'none'
    if (this.down.pointerId !== p.pointerId) return 'none'
    if (classifyPointerGesture(this.down, p, this.thresholdPx) !== 'drag') return 'none'
    this.dragging = true
    return 'drag'
  }

  end(p: GesturePoint): EndSignal {
    const down = this.down
    this.down = null
    if (!down) return 'none'
    if (this.dragging) {
      this.dragging = false
      return 'none'
    }
    const gesture = classifyPointerGesture(down, p, this.thresholdPx)
    if (gesture === 'cancel') return 'cancel'
    return gesture === 'click' ? 'click' : 'none'
  }

  cancel(): void {
    this.down = null
    this.dragging = false
  }
}
