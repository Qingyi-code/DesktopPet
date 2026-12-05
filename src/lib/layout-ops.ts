import { DEFAULT_GRID_COLS, resolveSize, toRenderItems } from './grid'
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
  cols = DEFAULT_GRID_COLS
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

export interface UndoState {
  snapshot: StoredItem[]
  removedId: string
}

/**
 * 删除单个条目会触发 verticalCompact，把下方的卡片整体上移并立即落盘。
 * 只插回被删的那一条，回到的是"被邻居占掉的"坐标，还得再被压一次。
 * 所以快照整份布局，撤销时整体还原。
 */
export function beginRemove(
  items: StoredItem[],
  instanceId: string
): { items: StoredItem[]; undo: UndoState | null } {
  if (!items.some((item) => item.i === instanceId)) {
    return { items, undo: null }
  }
  return {
    items: items.filter((item) => item.i !== instanceId),
    undo: { snapshot: items.map((item) => ({ ...item })), removedId: instanceId },
  }
}

export function applyUndo(undo: UndoState | null): StoredItem[] {
  return undo ? undo.snapshot.map((item) => ({ ...item })) : []
}

export function maxBottom(items: StoredItem[], cards: CardSpec[]): number {
  return items.reduce((bottom, item) => {
    const card = cards.find((c) => c.key === item.cardKey)
    const height = card ? resolveSize(card, item.sizeId).h : 1
    return Math.max(bottom, item.y + height)
  }, 0)
}

/** 首启播种：每个卡片按默认档放一张。id 固定，纯函数里不能用 randomUUID。 */
export function seedItems(cards: CardSpec[], cols = DEFAULT_GRID_COLS): StoredItem[] {
  const items: StoredItem[] = []
  cards.forEach((card, index) => {
    const size = resolveSize(card, card.defaultSizeId)
    const pos = findFirstFit(
      toGridRects(items, cards),
      { w: Math.min(size.w, cols), h: size.h },
      cols
    )
    items.push({
      i: `inst_seed_${index}`,
      cardKey: card.key,
      sizeId: card.defaultSizeId,
      ...pos,
    })
  })
  return items
}

/** 任一卡片在当前列数下越界（含插件已删除、按 1×1 算的卡片）就要重排 */
export function needsReflow(items: StoredItem[], cards: CardSpec[], cols: number): boolean {
  return items.some((item) => {
    const card = cards.find((c) => c.key === item.cardKey)
    const w = card ? Math.min(resolveSize(card, item.sizeId).w, cols) : 1
    return item.x < 0 || item.x + w > cols
  })
}

/**
 * 列数变小后旧坐标失效。按 (y, x) 阅读顺序重装：位置会变，但数量守恒、
 * 不重叠、可测。返回新数组，不改入参。
 */
export function reflowItems(items: StoredItem[], cards: CardSpec[], cols: number): StoredItem[] {
  const ordered = [...items].sort((a, b) => a.y - b.y || a.x - b.x)
  const placed: StoredItem[] = []
  for (const item of ordered) {
    const card = cards.find((c) => c.key === item.cardKey)
    const size = card ? resolveSize(card, item.sizeId) : { id: item.sizeId, w: 1, h: 1 }
    const pos = findFirstFit(
      toGridRects(placed, cards),
      { w: Math.min(size.w, cols), h: size.h },
      cols
    )
    placed.push({ ...item, ...pos })
  }
  return placed
}
