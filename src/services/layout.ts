import { invoke } from '@tauri-apps/api/core'
import type { StoredItem } from '../lib/grid'

/** 组件窗口的几何记忆（§8.1）。物理像素；x/y 缺失表示交给系统决定位置 */
export interface CardWindowRect {
  x?: number
  y?: number
  width: number
  height: number
}

export interface LayoutFile {
  version: number
  items: StoredItem[]
  windows: Record<string, CardWindowRect>
}

function emptyLayout(): LayoutFile {
  return { version: 1, items: [], windows: {} }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function sanitizeItem(value: unknown): StoredItem | null {
  if (!isRecord(value)) return null
  const { i, cardKey, sizeId, x, y } = value
  if (typeof i !== 'string' || i === '') return null
  if (typeof cardKey !== 'string') return null
  if (typeof sizeId !== 'string') return null
  if (!isFiniteNumber(x) || !isFiniteNumber(y)) return null
  return {
    i,
    cardKey,
    sizeId,
    x: Math.max(0, Math.trunc(x)),
    y: Math.max(0, Math.trunc(y)),
  }
}

/**
 * `windows` 段单独清洗：它坏了只丢这一段，**不算整份损坏**。
 * 判损坏会触发备份 + 重建，用户面板里所有卡片会一起消失。
 */
function sanitizeWindows(value: unknown): Record<string, CardWindowRect> {
  if (!isRecord(value)) return {}

  const windows: Record<string, CardWindowRect> = {}
  for (const [key, raw] of Object.entries(value)) {
    if (!key || !isRecord(raw)) continue
    const { x, y, width, height } = raw
    if (!isFiniteNumber(width) || !isFiniteNumber(height) || width <= 0 || height <= 0) continue
    const rect: CardWindowRect = { width, height }
    if (isFiniteNumber(x) && isFiniteNumber(y)) {
      rect.x = x
      rect.y = y
    }
    windows[key] = rect
  }
  return windows
}

/** 删卡片时把该实例的窗口几何一起清掉，否则记录会无限攒下去 */
export function pruneWindows(
  items: StoredItem[],
  windows: Record<string, CardWindowRect>
): Record<string, CardWindowRect> {
  const alive = new Set(items.map((item) => item.i))
  const next: Record<string, CardWindowRect> = {}
  for (const [key, rect] of Object.entries(windows)) {
    if (alive.has(key)) next[key] = rect
  }
  return next
}

export interface ParseResult {
  layout: LayoutFile
  /** 整体结构不认识，需要备份原文件——不能用空布局静默覆盖它 */
  corrupt: boolean
}

/**
 * 任何结构问题都回落空布局而不是抛错：布局文件损坏时用户该看到的是空白面板，
 * 不是白屏。但"回落"不等于"可以直接覆盖"，所以把损坏这件事单独报出来。
 *
 * 单个条目字段残缺不算损坏——跳过它、保留其余，用户还能拿回大部分布局。
 */
export function parseLayoutDetailed(raw: string | null): ParseResult {
  if (!raw) return { layout: emptyLayout(), corrupt: false }

  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { layout: emptyLayout(), corrupt: true }
  }

  if (!isRecord(data) || !Array.isArray(data.items)) {
    return { layout: emptyLayout(), corrupt: true }
  }
  if (data.version !== 1) {
    return { layout: emptyLayout(), corrupt: true }
  }

  const items = data.items.map(sanitizeItem).filter((item): item is StoredItem => item !== null)
  const windows = sanitizeWindows(data.windows)
  return { layout: { version: 1, items, windows }, corrupt: false }
}

export function parseLayout(raw: string | null): LayoutFile {
  return parseLayoutDetailed(raw).layout
}

export interface LoadLayoutResult {
  items: StoredItem[]
  windows: Record<string, CardWindowRect>
  /** 文件不存在（首启），应当播种 */
  missing: boolean
  /** 内容损坏，调用方应先备份再决定怎么继续 */
  corrupt: boolean
}

export async function loadLayout(): Promise<LoadLayoutResult> {
  const raw = await invoke<string | null>('load_layout')
  if (raw === null) return { items: [], windows: {}, missing: true, corrupt: false }
  const { layout, corrupt } = parseLayoutDetailed(raw)
  return { items: layout.items, windows: layout.windows, missing: false, corrupt }
}

export async function saveLayout(file: LayoutFile): Promise<void> {
  await invoke('save_layout', { json: JSON.stringify(file, null, 2) })
}
