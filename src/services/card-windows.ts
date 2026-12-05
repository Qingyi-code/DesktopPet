import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/window'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { canOpenCardWindow, cardWindowLabel, resolveCardWindowSize } from '../lib/card-window'
import type { CardSpec } from '../lib/grid'
import type { ExpandOptions, ExpandResult } from '../lib/plugin-api'
import type { CardWindowRect } from './layout'

/** 面板侧的几何记忆适配器。管理面板（`PanelWindow.vue`）用 reactive 对象实现它 */
export interface CardWindowStore {
  keys(): string[]
  get(instanceId: string): CardWindowRect | undefined
  set(instanceId: string, rect: CardWindowRect): void
  delete(instanceId: string): void
}

let store: CardWindowStore | null = null
const open = new Map<string, WebviewWindow>()
const subscribers = new Set<(instanceId: string, expanded: boolean) => void>()
const rectTimers = new Map<string, number>()

export function configureCardWindows(next: CardWindowStore): void {
  store = next
}

export function isCardWindowExpanded(instanceId: string): boolean {
  return open.has(instanceId)
}

export function subscribeCardWindows(
  cb: (instanceId: string, expanded: boolean) => void
): () => void {
  subscribers.add(cb)
  return () => subscribers.delete(cb)
}

function notify(instanceId: string, expanded: boolean): void {
  subscribers.forEach((cb) => {
    try {
      cb(instanceId, expanded)
    } catch (err) {
      console.error('组件窗口订阅者抛错', err)
    }
  })
}

/**
 * 几何写入防抖：拖动会连续触发 move 事件，每次都落盘等于每帧写一次文件。
 */
function queueRect(instanceId: string, rect: CardWindowRect): void {
  const current = store
  if (!current) return
  const existing = rectTimers.get(instanceId)
  if (existing !== undefined) window.clearTimeout(existing)
  rectTimers.set(
    instanceId,
    window.setTimeout(() => {
      rectTimers.delete(instanceId)
      current.set(instanceId, rect)
    }, 300)
  )
}

export async function requestExpand(
  card: CardSpec,
  instanceId: string,
  opts?: ExpandOptions
): Promise<ExpandResult> {
  if (!card.window) return { ok: false, reason: 'not-supported' }

  const existing = open.get(instanceId)
  if (existing) {
    await existing.setFocus().catch(() => undefined)
    return { ok: true }
  }

  const current = store
  // 只能数**真的开着**的窗口。几何记忆里的键在关窗后仍然留着（下次要回到原位），
  // 拿它当计数会让用户开开关关几张之后再也打不开新窗口
  if (!canOpenCardWindow(open.size)) {
    return { ok: false, reason: 'too-many-windows' }
  }

  const size = resolveCardWindowSize(card)
  const width = Math.max(size.width, opts?.width ?? 0)
  const height = Math.max(size.height, opts?.height ?? 0)
  const label = cardWindowLabel(instanceId)

  const win = new WebviewWindow(label, {
    url: 'index.html',
    title: opts?.title ?? card.title,
    width,
    height,
    minWidth: size.minWidth,
    minHeight: size.minHeight,
    decorations: true,
    resizable: true,
    skipTaskbar: false,
    // 系统层会拦在网页前面，插件就收不到 `drop` 的文件
    dragDropEnabled: false,
  })

  const created = await new Promise<boolean>((resolve) => {
    void win.once('tauri://created', () => resolve(true))
    void win.once('tauri://error', () => resolve(false))
  })
  if (!created) {
    console.error(`[${instanceId}] 组件窗口创建失败`)
    return { ok: false, reason: 'failed' }
  }

  open.set(instanceId, win)

  // 恢复上次几何：一律物理像素。换算成逻辑坐标再交给创建参数，混合 DPI 下会整屏错位
  const saved = current?.get(instanceId)
  if (saved) {
    if (saved.x !== undefined && saved.y !== undefined) {
      await win.setPosition(new PhysicalPosition(saved.x, saved.y)).catch(() => undefined)
    }
    await win
      .setSize(new PhysicalSize(saved.width, saved.height))
      .catch(() => undefined)
  }

  void win.onMoved(({ payload }) => {
    const previous = current?.get(instanceId)
    queueRect(instanceId, {
      x: payload.x,
      y: payload.y,
      width: previous?.width ?? width,
      height: previous?.height ?? height,
    })
  })
  void win.onResized(({ payload }) => {
    const previous = current?.get(instanceId)
    queueRect(instanceId, {
      ...(previous?.x !== undefined && previous?.y !== undefined
        ? { x: previous.x, y: previous.y }
        : {}),
      width: payload.width,
      height: payload.height,
    })
  })

  // 关闭不删几何记忆：下次开窗要回到上次的位置（§8.1）。删除卡片时才由 pruneWindows 清掉
  void win.once('tauri://destroyed', () => {
    open.delete(instanceId)
    notify(instanceId, false)
  })

  notify(instanceId, true)
  return { ok: true }
}

export async function closeCardWindow(instanceId: string): Promise<void> {
  const win = open.get(instanceId)
  if (!win) return
  await win.destroy().catch(() => undefined)
  open.delete(instanceId)
  notify(instanceId, false)
}

export async function closeAllCardWindows(): Promise<void> {
  const windows = [...open.values()]
  open.clear()
  await Promise.all(windows.map((win) => win.destroy().catch(() => undefined)))
}
