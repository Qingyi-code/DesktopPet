import { invoke } from '@tauri-apps/api/core'
import { emit } from '@tauri-apps/api/event'
import type { Notifier } from '../lib/plugin-api'

/** 降级提示：系统通知发不出去时，面板接住这条事件显示自己的提示条 */
export const NOTICE_EVENT = 'dp://notice'

type Invoker = (command: string, args?: unknown) => Promise<unknown>
type Emitter = (event: string, payload: unknown) => Promise<void>

/**
 * 无权限 / 平台不支持时返回 `false`，不发系统通知也不抛异常（§8.5）：
 * 宿主的责任只是让插件知道"没发出去"，怎么提示由插件决定。
 */
export function createNotifier(
  invokeFn: Invoker = invoke as Invoker,
  emitFn: Emitter = emit
): Notifier {
  return async ({ title, body }) => {
    if (!title.trim() && !body.trim()) return false

    const sent = await invokeFn('plugin_notify', { title, body })
    if (sent === true) return true

    try {
      await emitFn(NOTICE_EVENT, { message: `通知未送达：${title.trim() || body.trim()}` })
    } catch (err) {
      console.error('[notify] 降级提示也发不出去', err)
    }
    return false
  }
}
