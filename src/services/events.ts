import type { EventBus } from '../lib/plugin-api'

/**
 * 窗口内事件总线（§8.5）。一个 webview 一份，**不能做成模块级单例**：
 * 面板与组件窗口是两个 webview，共用一个 bus 只会让人误以为事件跨窗口了。
 */
export function createEventBus(): EventBus {
  const channels = new Map<string, Set<(payload: unknown) => void>>()

  return {
    on(channel, cb) {
      const set = channels.get(channel) ?? new Set()
      set.add(cb)
      channels.set(channel, set)
      return () => {
        set.delete(cb)
      }
    },

    off(channel, cb) {
      channels.get(channel)?.delete(cb)
    },

    emit(channel, payload) {
      const set = channels.get(channel)
      if (!set) return
      // 先复制：回调里取消订阅不能影响本轮派发
      for (const cb of [...set]) {
        try {
          cb(payload)
        } catch (err) {
          console.error(`[events] ${channel} 的订阅者抛错`, err)
        }
      }
    },
  }
}
