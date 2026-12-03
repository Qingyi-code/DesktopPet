import { DEFAULT_CARD_WINDOW } from './grid'
import type { CardSpec, CardWindow } from './grid'

/** §8.1：同时存在的组件窗口上限。再开就是拿内存换便利 */
export const MAX_CARD_WINDOWS = 8

const LABEL_PREFIX = 'card-'

export function cardWindowLabel(instanceId: string): string {
  return `${LABEL_PREFIX}${instanceId}`
}

/** `main.ts` 靠它把 webview 路由到卡片窗口；非组件窗口返回 null */
export function instanceIdFromLabel(label: string): string | null {
  if (!label.startsWith(LABEL_PREFIX)) return null
  const instanceId = label.slice(LABEL_PREFIX.length)
  return instanceId === '' ? null : instanceId
}

/**
 * 卡片声明 → 实际窗口尺寸。清单把最小值写得比默认值大时，默认值跟着抬上去——
 * 产出一个比声明最小尺寸还小的窗口没有意义。
 */
export function resolveCardWindowSize(card: CardSpec | null): CardWindow {
  const declared = card?.window
  if (!declared) return { ...DEFAULT_CARD_WINDOW }
  return {
    width: Math.max(declared.width, declared.minWidth),
    height: Math.max(declared.height, declared.minHeight),
    minWidth: declared.minWidth,
    minHeight: declared.minHeight,
  }
}

export function canOpenCardWindow(openCount: number): boolean {
  return openCount < MAX_CARD_WINDOWS
}

/**
 * 卡片内容该显示哪一种状态。加载失败优先于已开窗：失败时面板若还显示"已在窗口打开"，
 * 用户会以为窗口里能操作，实际那边也没起来，而且没有任何重试入口。
 */
export function resolveCardState(input: {
  expanded: boolean
  moduleStatus: 'ok' | 'no-code' | 'failed'
}): 'normal' | 'expanded' | 'failed' {
  if (input.moduleStatus === 'failed') return 'failed'
  return input.expanded ? 'expanded' : 'normal'
}
