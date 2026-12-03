import { GRID_COLS, resolveSize, toRenderItems } from './grid'
import type { CardSpec, GridRect, StoredItem } from './grid'

export function toGridRects(items: StoredItem[], cards: CardSpec[]): GridRect[] {
  return toRenderItems(items, cards).map(({ x, y, w, h }) => ({ x, y, w, h }))
}

/**
 * 从 (0,0) 起逐行扫描第一个能完整放下 w×h 的空位。
 * 放不下时追加到所有卡片占据的最低行之下，x 归零。
 */
export function findFirstFit(
  occupied: GridRect[],
  size: { w: number; h: number },
  cols = GRID_COLS
): { x: number; y: number } {
  const w = Math.min(Math.max(1, size.w), cols)
  const h = Math.max(1, size.h)
  const maxY = occupied.reduce((bottom, r) => Math.max(bottom, r.y + r.h), 0)

  for (let y = 0; y <= maxY; y++) {
    for (let x = 0; x + w <= cols; x++) {
      const collides = occupied.some(
        (r) => x < r.x + r.w && r.x < x + w && y < r.y + r.h && r.y < y + h
      )
      if (!collides) return { x, y }
    }
  }

  return { x: 0, y: maxY }
}

export function removeItem(items: StoredItem[], instanceId: string): StoredItem[] {
  return items.filter((item) => item.i !== instanceId)
}

/** 幂等：已存在同 i 时原样返回，避免撤销被连点后出现重复条目 */
export function insertItem(items: StoredItem[], item: StoredItem): StoredItem[] {
  if (items.some((existing) => existing.i === item.i)) return items
  return [...items, item].sort((a, b) => a.x - b.x || a.y - b.y)
}

export function maxBottom(items: StoredItem[], cards: CardSpec[]): number {
  return items.reduce((bottom, item) => {
    const card = cards.find((c) => c.key === item.cardKey)
    const height = card ? resolveSize(card, item.sizeId).h : 1
    return Math.max(bottom, item.y + height)
  }, 0)
}

/** 首启播种：每个卡片按默认档放一张。id 固定，纯函数里不能用 randomUUID。 */
export function seedItems(cards: CardSpec[]): StoredItem[] {
  const items: StoredItem[] = []
  cards.forEach((card, index) => {
    const size = resolveSize(card, card.defaultSizeId)
    const pos = findFirstFit(toGridRects(items, cards), { w: size.w, h: size.h })
    items.push({
      i: `inst_seed_${index}`,
      cardKey: card.key,
      sizeId: card.defaultSizeId,
      ...pos,
    })
  })
  return items
}
