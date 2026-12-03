import { invoke } from '@tauri-apps/api/core'
import type { StoredItem } from '../lib/grid'

export interface LayoutFile {
  version: number
  items: StoredItem[]
}

function emptyLayout(): LayoutFile {
  return { version: 1, items: [] }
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
 * 任何结构问题都回落空布局而不是抛错：布局文件损坏时用户该看到的是空白面板，
 * 不是白屏。
 */
export function parseLayout(raw: string | null): LayoutFile {
  if (!raw) return emptyLayout()
  try {
    const data: unknown = JSON.parse(raw)
    if (!isRecord(data) || !Array.isArray(data.items)) return emptyLayout()
    const items = data.items
      .map(sanitizeItem)
      .filter((item): item is StoredItem => item !== null)
    return { version: 1, items }
  } catch {
    return emptyLayout()
  }
}

/** null 表示文件不存在（首启），与"文件损坏回落空布局"是两回事。 */
export async function loadLayout(): Promise<LayoutFile | null> {
  const raw = await invoke<string | null>('load_layout')
  if (raw === null) return null
  return parseLayout(raw)
}

export async function saveLayout(file: LayoutFile): Promise<void> {
  await invoke('save_layout', { json: JSON.stringify(file, null, 2) })
}
