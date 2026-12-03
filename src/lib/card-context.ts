import type { CardContext, CardSize, Logger, ThemeAccess } from './plugin-api'
import { createLogger } from './plugin-logger'

export interface CardContextHandle {
  ctx: CardContext
  /** 尺寸变了：原地更新 `ctx.size` 并通知 onResize 订阅者 */
  updateSize(size: CardSize): void
  /** 执行 onDispose 回调、断开明暗监听。**必须**在卸载卡片时调用 */
  dispose(): void
}

const DARK_QUERY = '(prefers-color-scheme: dark)'

function createThemeAccess(onDispose: (fn: () => void) => void): ThemeAccess {
  const media = window.matchMedia(DARK_QUERY)
  const subscribers = new Set<() => void>()

  const notify = (): void => {
    subscribers.forEach((cb) => {
      try {
        cb()
      } catch (err) {
        console.error('主题回调抛错', err)
      }
    })
  }

  media.addEventListener('change', notify)
  onDispose(() => {
    media.removeEventListener('change', notify)
    subscribers.clear()
  })

  return {
    // 从宿主 :root 读实际色值：插件不需要自己维护色表，也不需要知道当前明暗
    getColor(token) {
      const name = token.startsWith('--') ? token : `--dp-color-${token}`
      const value = getComputedStyle(document.documentElement).getPropertyValue(name)
      return value.trim()
    },
    scheme() {
      return media.matches ? 'dark' : 'light'
    },
    onChange(cb) {
      subscribers.add(cb)
      return () => subscribers.delete(cb)
    },
  }
}

export function createCardContext(options: {
  pluginId: string
  cardId: string
  instanceId: string
  instanceIndex: number
  initialSize: CardSize
}): CardContextHandle {
  const disposeHooks: (() => void)[] = []
  const resizeSubscribers = new Set<(size: CardSize) => void>()
  const log: Logger = createLogger(`${options.pluginId}:${options.cardId}`)

  const ctx: CardContext = {
    pluginId: options.pluginId,
    cardId: options.cardId,
    instanceId: options.instanceId,
    instanceIndex: options.instanceIndex,
    // 原地复用同一个对象：插件在 mount 里存下 ctx.size 的引用时，拿到的应该是会变的那个
    size: { ...options.initialSize },
    onResize(cb) {
      resizeSubscribers.add(cb)
      return () => resizeSubscribers.delete(cb)
    },
    theme: createThemeAccess((fn) => disposeHooks.push(fn)),
    log,
    onDispose(fn) {
      disposeHooks.push(fn)
    },
  }

  let disposed = false

  return {
    ctx,
    updateSize(size) {
      if (disposed) return
      const changed =
        size.width !== ctx.size.width ||
        size.height !== ctx.size.height ||
        size.cols !== ctx.size.cols ||
        size.rows !== ctx.size.rows ||
        size.sizeId !== ctx.size.sizeId
      if (!changed) return

      Object.assign(ctx.size, size)
      resizeSubscribers.forEach((cb) => {
        try {
          cb(ctx.size)
        } catch (err) {
          log.error('onResize 回调抛错', err)
        }
      })
    },
    dispose() {
      if (disposed) return
      disposed = true
      resizeSubscribers.clear()
      // 从后往前跑：后注册的清理通常是先建立的外层资源
      for (let i = disposeHooks.length - 1; i >= 0; i -= 1) {
        try {
          disposeHooks[i]()
        } catch (err) {
          log.error('onDispose 回调抛错', err)
        }
      }
      disposeHooks.length = 0
    },
  }
}
