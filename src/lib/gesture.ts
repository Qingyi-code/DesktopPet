export interface Point {
  x: number
  y: number
}

export type PointerGesture = 'click' | 'drag' | 'cancel'

export function classifyPointerGesture(
  down: Point & { pointerId: number },
  up: Point & { pointerId: number },
  thresholdPx = 4
): PointerGesture {
  if (down.pointerId !== up.pointerId) return 'cancel'
  const dx = up.x - down.x
  const dy = up.y - down.y
  return Math.sqrt(dx * dx + dy * dy) <= thresholdPx ? 'click' : 'drag'
}
