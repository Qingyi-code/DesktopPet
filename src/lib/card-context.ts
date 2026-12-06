import type {
  CardContext,
  CardSize,
  CommandService,
  EventBus,
  ExpandOptions,
  ExpandResult,
  Logger,
  LlmService,
  Notifier,
  PetService,
  Storage,
  ThemeAccess,
} from './plugin-api'
import { createLogger } from './plugin-logger'
import { createInstanceStorage, createSharedStorage } from '../services/plugin-storage'
import { defaultResolver } from '../services/app-paths'
import { createFileService } from '../services/plugin-files'
import { createEventBus } from '../services/events'
import { createPetService } from '../services/pet-service'
import { createNotifier } from '../services/plugin-notify'
import { createCommandRegistry } from '../services/plugin-commands'
import { createLlmService } from '../services/llm'
import { readScheme, subscribeScheme } from '../theme/scheme'

export interface CardContextHandle {
  ctx: CardContext
  /** 尺寸变了：原地更新 `ctx.size` 并通知 onResize 订阅者 */
  updateSize(size: CardSize): void
  /** 开窗状态变了：同步 `ctx.isExpanded` 并通知 onExpandChanged 订阅者 */
  setExpanded(expanded: boolean): void
  /** 执行 onDispose 回调、断开明暗监听。**必须**在卸载卡片时调用 */
  dispose(): void
}

const DARK_QUERY = '(prefers-color-scheme: dark)'

/**
 * 颜色简写解析成 M3 角色变量；传全名（`--` 开头）原样使用，
 * 插件也可以显式写旧前缀或任意自定义变量。
 */
export function colorVarName(token: string): string {
  return token.startsWith('--') ? token : `--md-sys-color-${token}`
}

function createThemeAccess(onDispose: (fn: () => void) => void): ThemeAccess {
  const subscribers = new Set<() => void>()
  // 懒创建：无 DOM 的环境里构造卡片上下文不该因为 matchMedia 抛错
  let media: MediaQueryList | undefined
  const systemDark = (): boolean => {
    media ??= window.matchMedia(DARK_QUERY)
    return media.matches
  }

  const notify = (): void => {
    subscribers.forEach((cb) => {
      try {
        cb()
      } catch (err) {
        console.error('主题回调抛错', err)
      }
    })
  }

  const off = subscribeScheme(notify)
  onDispose(() => {
    off()
    subscribers.clear()
  })

  return {
    // 从宿主 :root 读实际色值：插件不需要自己维护色表，也不需要知道当前明暗
    getColor(token) {
      const name = colorVarName(token)
      const value = getComputedStyle(document.documentElement).getPropertyValue(name)
      return value.trim()
    },
    scheme() {
      return readScheme(systemDark)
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
  isExpanded?: boolean
  requestExpand?: (opts?: ExpandOptions) => Promise<ExpandResult>
  /** 仅测试注入：默认按 pluginId + instanceId 现造，作用域在宿主侧绑定 */
  storage?: Storage
  sharedStorage?: Storage
  /** 测试注入用；默认走真实 `invoke` */
  invokeFn?: (command: string, args?: unknown, opts?: unknown) => Promise<unknown>
  /** 同一插件的所有卡片共用宿主给的那一份；不传就现造一个 */
  events?: EventBus
  pet?: PetService
  notify?: Notifier
  commands?: CommandService
  llm?: LlmService
}): CardContextHandle {
  const disposeHooks: (() => void)[] = []
  const resizeSubscribers = new Set<(size: CardSize) => void>()
  const expandSubscribers = new Set<(expanded: boolean) => void>()
  const log: Logger = createLogger(`${options.pluginId}:${options.cardId}`)
  let expanded = options.isExpanded ?? false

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
    // blob 模块没有 base URL，插件目录内的资源只能走宿主拼的 asset URL（§8.4.2）
    asset(path) {
      const url = defaultResolver().assetUrl(options.pluginId, path)
      if (!url) log.warn('资源路径越界或宿主未就绪', path)
      return url
    },
    services: {
      // 作用域绑在对象上：插件拿到就已经是本实例的，没法传错 instanceId
      storage: options.storage ?? createInstanceStorage(options.pluginId, options.instanceId),
      sharedStorage: options.sharedStorage ?? createSharedStorage(options.pluginId),
      files: createFileService(options.pluginId, options.instanceId, options.invokeFn),
      events: options.events ?? createEventBus(),
      pet: options.pet ?? createPetService(),
      notify: options.notify ?? createNotifier(options.invokeFn),
      commands: options.commands ?? createCommandRegistry(),
      llm: options.llm ?? createLlmService(),
    },
    log,
    requestExpand:
      options.requestExpand ??
      // 没接窗口管理器的宿主（以及组件窗口里的实例）走这条，插件据此提示"此组件不支持独立窗口"
      (async () => ({ ok: false, reason: 'not-supported' as const })),
    get isExpanded() {
      return expanded
    },
    onExpandChanged(cb) {
      expandSubscribers.add(cb)
      return () => expandSubscribers.delete(cb)
    },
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
    setExpanded(next) {
      if (disposed || next === expanded) return
      expanded = next
      expandSubscribers.forEach((cb) => {
        try {
          cb(expanded)
        } catch (err) {
          log.error('onExpandChanged 回调抛错', err)
        }
      })
    },
    dispose() {
      if (disposed) return
      disposed = true
      resizeSubscribers.clear()
      expandSubscribers.clear()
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
