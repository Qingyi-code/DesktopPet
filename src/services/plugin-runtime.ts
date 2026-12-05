import { invoke } from '@tauri-apps/api/core'
import type { CardSpec } from '../lib/grid'
import type {
  CardModule,
  PluginContext,
  PluginModule,
  PluginServices,
} from '../lib/plugin-api'
import { createLogger } from '../lib/plugin-logger'
import type { PluginCatalog } from './plugin-registry'
import { createSharedStorage } from './plugin-storage'
import { createEventBus } from './events'
import { createPetService } from './pet-service'
import { createNotifier } from './plugin-notify'
import { createCommandRegistry } from './plugin-commands'
import { createLlmService } from './llm'

interface ActivatedPlugin {
  cards: Map<string, CardModule>
  /** 插件级服务：同一插件的所有卡片共用这一份（§8.5） */
  services: PluginServices
}

let catalog: PluginCatalog | null = null

/**
 * 一个插件只激活一次。缓存的是 Promise 而不是结果：两张卡片同时挂载时，
 * 第二次调用必须等第一次，否则 `activate` 会跑两遍、开两个计时器。
 */
const activations = new Map<string, Promise<ActivatedPlugin | null>>()

/** 失败原因留给卡片显示，用户看不到控制台 */
const activationErrors = new Map<string, string>()

/** 命令是窗口级的：id 写成 `pluginId:commandId` 就是为了跨插件唯一（§8.5） */
const commandRegistry = createCommandRegistry()

/** Phase A 不卸载插件（§8.4.2 第 6 条），blob URL 留到面板窗口销毁再回收 */
const moduleUrls: string[] = []

/**
 * 丢掉某个插件的激活缓存。卡片上的"重试"必须先调它：
 * 激活失败时缓存里存的是一个已 reject 的 Promise，不清掉的话重试只会立刻拿到同一个失败。
 */
export function resetPluginActivation(pluginId: string): void {
  activations.delete(pluginId)
  activationErrors.delete(pluginId)
}

export function configurePluginRuntime(next: PluginCatalog): void {
  catalog = next
  activations.clear()
  activationErrors.clear()
  commandRegistry.clear()
}

export function disposePluginRuntime(): void {
  for (const url of moduleUrls) URL.revokeObjectURL(url)
  moduleUrls.length = 0
  activations.clear()
  commandRegistry.clear()
  catalog = null
}

export type CardModuleStatus = 'ok' | 'no-code' | 'failed'

export interface LoadedCardModule {
  status: CardModuleStatus
  module?: CardModule
  error?: string
  /** 卡片上下文要用同一份服务实例，否则同一插件的两张卡片各有一个事件总线 */
  services?: PluginServices
}

const MAX_ERROR_LENGTH = 120

function shortError(message: string): string {
  return message.length > MAX_ERROR_LENGTH ? `${message.slice(0, MAX_ERROR_LENGTH)}…` : message
}

/**
 * 三种结果必须分开，因为卡片要显示不同的东西：
 * `no-code` 是内置示例卡这种"本来就没有代码"，画标题即可；
 * `failed` 是插件坏了，必须给用户重试入口，不能假装只是没内容。
 */
export async function loadCardModule(card: CardSpec): Promise<LoadedCardModule> {
  const current = catalog
  if (!current) return { status: 'failed', error: '插件目录尚未加载' }

  const known =
    current.builtinModules.has(card.pluginId) || current.filePluginIds.has(card.pluginId)
  if (!known) return { status: 'no-code' }

  const activated = await activate(current, card.pluginId)
  if (!activated) {
    return { status: 'failed', error: shortError(activationErrors.get(card.pluginId) ?? '插件加载失败') }
  }

  const module = activated.cards.get(card.cardId)
  if (!module) {
    return { status: 'failed', error: shortError(`插件没有注册组件 ${card.cardId}`) }
  }
  return { status: 'ok', module, services: activated.services }
}

function activate(cat: PluginCatalog, pluginId: string): Promise<ActivatedPlugin | null> {
  const cached = activations.get(pluginId)
  if (cached) return cached

  const task = runActivate(cat, pluginId).catch((err) => {
    console.error(`[${pluginId}] 激活失败`, err)
    activationErrors.set(pluginId, err instanceof Error ? err.message : String(err))
    return null
  })
  activations.set(pluginId, task)
  return task
}

async function runActivate(
  cat: PluginCatalog,
  pluginId: string
): Promise<ActivatedPlugin | null> {
  const builtin = cat.builtinModules.get(pluginId)
  const module = builtin ?? (cat.filePluginIds.has(pluginId) ? await loadFromDisk(pluginId) : null)
  if (!module) return null

  const cards = new Map<string, CardModule>()
  const disposeHooks: (() => void)[] = []
  const log = createLogger(pluginId)
  const services: PluginServices = {
    events: createEventBus(),
    pet: createPetService(),
    notify: createNotifier(),
    commands: commandRegistry,
    llm: createLlmService(),
  }

  const ctx: PluginContext = {
    pluginId,
    version: cat.versions.get(pluginId) ?? '0.0.0',
    registerCard(id, card) {
      if (!id) {
        log.warn('registerCard 收到空 id，已忽略')
        return
      }
      cards.set(id, card)
    },
    registerCommand(id, run) {
      commandRegistry.register(pluginId, id, run)
    },
    // 插件级只给 sharedStorage：storage 必须绑 instanceId，放进 activate 就会串实例
    services: { ...services, sharedStorage: createSharedStorage(pluginId) },
    log,
    // 插件卸载在 Phase A 还没有触发点（面板窗口与进程同生命周期），先收着
    onDispose(fn) {
      disposeHooks.push(fn)
    },
  }

  const result = await module.activate(ctx)
  if (typeof result === 'function') disposeHooks.push(result)

  return { cards, services }
}

/**
 * blob 是同源、MIME 可控的，只有它能稳定地在三平台加载插件 ESM；
 * `file://` 被 webview 禁止，asset 协议要吃 MIME + CORS 双重限制（§8.4.2）。
 */
async function loadFromDisk(pluginId: string): Promise<PluginModule | null> {
  const source = await invoke<string>('read_plugin_source', { pluginId })
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
  moduleUrls.push(url)

  const loaded = (await import(/* @vite-ignore */ url)) as Partial<PluginModule> & {
    default?: Partial<PluginModule>
  }
  const candidate = (loaded.activate ? loaded : loaded.default) as PluginModule | undefined
  if (!candidate || typeof candidate.activate !== 'function') {
    console.error(`[${pluginId}] 入口模块没有导出 activate()`)
    return null
  }
  return candidate
}
