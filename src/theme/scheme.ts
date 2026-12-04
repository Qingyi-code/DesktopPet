import type { SchemeName } from './types'

type Listener = (scheme: SchemeName) => void

const listeners = new Set<Listener>()

/** 插件用它在明暗或主题变化时重绘 canvas。 */
export function subscribeScheme(cb: Listener): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export function notifyScheme(scheme: SchemeName): void {
  // 复制一份再遍历：订阅者在回调里取消订阅不该影响本轮通知
  for (const listener of [...listeners]) listener(scheme)
}

/**
 * 宿主已经把"当前生效的明暗"写在根节点上，优先读它——用户强制深色时
 * `prefers-color-scheme` 还是浅色，读系统会得到相反答案。
 */
export function readScheme(fallback: () => boolean): SchemeName {
  if (typeof document !== 'undefined') {
    const value = document.documentElement?.dataset?.scheme
    if (value === 'dark' || value === 'light') return value
  }
  return fallback() ? 'dark' : 'light'
}
