export const DEFAULT_GRID_COLS = 8
export const MIN_GRID_COLS = 4
export const MAX_GRID_COLS = 12
/** 展开的组件窗口内部栅格，固定 8×8，不跟面板列数变 */
export const CARD_CONTENT_COLS = 8
export const GRID_MARGIN = 8

export function normalizeCols(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_GRID_COLS
  return Math.min(MAX_GRID_COLS, Math.max(MIN_GRID_COLS, Math.round(value)))
}

export interface SizeSpec {
  id: string
  w: number
  h: number
  label?: string
}

/** 组件窗口尺寸（§8.1）。坐标不在这里——那是窗口管理器的事 */
export interface CardWindow {
  width: number
  height: number
  minWidth: number
  minHeight: number
}

/** §8.1 的缺省：640×480，最小 480×360。清单未声明时用它 */
export const DEFAULT_CARD_WINDOW: CardWindow = {
  width: 640,
  height: 480,
  minWidth: 480,
  minHeight: 360,
}

export interface CardSpec {
  /**
   * 存储键，`layout.json` 里存的就是它。对宿主不透明：
   * 内置示例沿用了 `demo.clock` 这类老键，磁盘插件用 `pluginId:cardId`。
   * 不统一格式是故意的——改格式等于让老布局整批失效。
   */
  key: string
  /** 组件类型 id，对应清单里的 `contributes.cards[].id` */
  cardId: string
  title: string
  /** 列表按它分组：一个插件一格，同插件的组件收在同一个可折叠分组里 */
  pluginId: string
  pluginName: string
  defaultSizeId: string
  sizes: SizeSpec[]
  /** 声明了就能开组件窗口；没有则 `requestExpand()` 返回 not-supported */
  window?: CardWindow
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
 * 入参是 GridLayout 根元素的宽度（= 面板内容区宽度，不含任何外边距）。
 *
 * 必须与 grid-layout-plus 内部的列宽算法同源，否则 rowHeight 与插件实际排出的
 * 列宽不一致，单元格就不是正方形：
 *   node_modules/grid-layout-plus/dist/grid-layout-plus.mjs 里的 Re() 是
 *   (containerWidth - margin[0] * (colNum + 1)) / colNum
 * 所以这里也是 (cols + 1) 次间距，左右各一个加列间各一个。
 * 外边距不要另外用 padding 提供，否则两边各减一次会差 2px。
 */
export function columnWidth(
  gridWidth: number,
  cols = DEFAULT_GRID_COLS,
  marginPx = GRID_MARGIN
): number {
  return (gridWidth - marginPx * (cols + 1)) / cols
}

/**
 * 档位放大后 x + w 可能越过右边界。不钳制的话 grid-layout-plus 会把可视 x 直接
 * 归零（correctBounds），卡片瞬移到最左并把非法坐标写进布局。
 */
export function clampX(x: number, w: number, cols = DEFAULT_GRID_COLS): number {
  return Math.max(0, Math.min(x, cols - w))
}

export function resolveSize(card: CardSpec, sizeId: string): SizeSpec {
  const hit = card.sizes.find((s) => s.id === sizeId)
  if (hit) return hit
  const fallback = card.sizes.find((s) => s.id === card.defaultSizeId)
  return fallback ?? card.sizes[0] ?? { id: sizeId, w: 1, h: 1 }
}

export function toRenderItems(
  items: StoredItem[],
  cards: CardSpec[],
  cols = DEFAULT_GRID_COLS
): RenderItem[] {
  return items.map((item) => {
    const card = cards.find((c) => c.key === item.cardKey)
    const size = card ? resolveSize(card, item.sizeId) : { id: item.sizeId, w: 1, h: 1 }
    // 只钳渲染宽度，不动 sizeId：插件最大声明 3 宽，4 列时仍要防止越界
    return { i: item.i, x: item.x, y: item.y, w: Math.min(size.w, cols), h: size.h }
  })
}

export function fromRenderItems(render: RenderItem[], items: StoredItem[]): StoredItem[] {
  return items.map((item) => {
    const r = render.find((entry) => entry.i === item.i)
    return r ? { ...item, x: r.x, y: r.y } : item
  })
}
