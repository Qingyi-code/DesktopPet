export const GRID_COLS = 8
export const GRID_MARGIN = 8

export interface SizeSpec {
  id: string
  w: number
  h: number
  label?: string
}

export interface CardSpec {
  key: string
  title: string
  defaultSizeId: string
  sizes: SizeSpec[]
}

/** 存储态：只有档位与格坐标，不含像素 */
export interface StoredItem {
  i: string
  cardKey: string
  sizeId: string
  x: number
  y: number
}

/** 渲染态：grid-layout-plus 要求的格式 */
export interface RenderItem {
  i: string
  x: number
  y: number
  w: number
  h: number
}

export interface GridRect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * 入参是网格可用宽度（.panel-canvas 的 contentRect.width，已排除左右各一个外边距）。
 * 所以这里只减列间间距，不能再减一遍外边距。
 */
export function columnWidth(
  gridWidth: number,
  cols = GRID_COLS,
  marginPx = GRID_MARGIN
): number {
  return (gridWidth - marginPx * (cols - 1)) / cols
}

export function resolveSize(card: CardSpec, sizeId: string): SizeSpec {
  const hit = card.sizes.find((s) => s.id === sizeId)
  if (hit) return hit
  const fallback = card.sizes.find((s) => s.id === card.defaultSizeId)
  return fallback ?? card.sizes[0] ?? { id: sizeId, w: 1, h: 1 }
}

export function toRenderItems(items: StoredItem[], cards: CardSpec[]): RenderItem[] {
  return items.map((item) => {
    const card = cards.find((c) => c.key === item.cardKey)
    const size = card ? resolveSize(card, item.sizeId) : { id: item.sizeId, w: 1, h: 1 }
    return { i: item.i, x: item.x, y: item.y, w: size.w, h: size.h }
  })
}

export function fromRenderItems(render: RenderItem[], items: StoredItem[]): StoredItem[] {
  return items.map((item) => {
    const r = render.find((entry) => entry.i === item.i)
    return r ? { ...item, x: r.x, y: r.y } : item
  })
}
