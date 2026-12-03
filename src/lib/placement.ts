import type { Point } from './gesture'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Size {
  width: number
  height: number
}

export const PANEL_DEFAULT_SIZE: Size = { width: 900, height: 640 }
export const PANEL_GAP_PX = 8

/**
 * 面板可缩放，用户拉大后隐藏再打开时若仍按默认尺寸算边界，
 * 面板会露出屏幕外。优先用实际尺寸，读不到（窗口已销毁等）才回落。
 */
export function resolvePanelSize(actual: Size | null): Size {
  if (actual && actual.width > 0 && actual.height > 0) {
    return { width: actual.width, height: actual.height }
  }
  return { width: PANEL_DEFAULT_SIZE.width, height: PANEL_DEFAULT_SIZE.height }
}

export function placePanelBeside(
  pet: Rect,
  panel: Size,
  workArea: Rect,
  gapPx = PANEL_GAP_PX
): Point {
  const right = pet.x + pet.width + gapPx
  const left = pet.x - panel.width - gapPx
  const minX = workArea.x
  const maxX = workArea.x + workArea.width - panel.width
  const minY = workArea.y
  const maxY = workArea.y + workArea.height - panel.height

  let x: number
  if (right <= maxX) x = right
  else if (left >= minX) x = left
  else x = maxX >= minX ? maxX : minX

  return { x, y: Math.min(Math.max(pet.y, minY), Math.max(minY, maxY)) }
}
