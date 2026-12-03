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
