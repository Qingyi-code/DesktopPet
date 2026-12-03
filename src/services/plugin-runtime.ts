import { invoke } from '@tauri-apps/api/core'
import type { CardSpec } from '../lib/grid'
import type { CardModule, PluginContext, PluginModule } from '../lib/plugin-api'
import { createLogger } from '../lib/plugin-logger'
import type { PluginCatalog } from './plugin-registry'

interface ActivatedPlugin {
  cards: Map<string, CardModule>
}

let catalog: PluginCatalog | null = null

/**
 * 一个插件只激活一次。缓存的是 Promise 而不是结果：两张卡片同时挂载时，
 * 第二次调用必须等第一次，否则 `activate` 会跑两遍、开两个计时器。
 */
const activations = new Map<string, Promise<ActivatedPlugin | null>>()

/** Phase A 不卸载插件（§8.4.2 第 6 条），blob URL 留到面板窗口销毁再回收 */
const moduleUrls: string[] = []

export function configurePluginRuntime(next: PluginCatalog): void {
  catalog = next
  activations.clear()
}

export function disposePluginRuntime(): void {
  for (const url of moduleUrls) URL.revokeObjectURL(url)
  moduleUrls.length = 0
  activations.clear()
  catalog = null
}

export async function getCardModule(card: CardSpec): Promise<CardModule | null> {
  const current = catalog
  if (!current) return null

  const activated = await activate(current, card.pluginId)
  if (!activated) return null

  const module = activated.cards.get(card.cardId)
  if (!module) {
    console.warn(`[${card.pluginId}] 声明了组件 ${card.cardId}，但没有 registerCard`)
    return null
  }
  return module
}

function activate(cat: PluginCatalog, pluginId: string): Promise<ActivatedPlugin | null> {
  const cached = activations.get(pluginId)
  if (cached) return cached

  const task = runActivate(cat, pluginId).catch((err) => {
    console.error(`[${pluginId}] 激活失败`, err)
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
    log,
    // 插件卸载在 Phase A 还没有触发点（面板窗口与进程同生命周期），先收着
    onDispose(fn) {
      disposeHooks.push(fn)
    },
  }

  const result = await module.activate(ctx)
  if (typeof result === 'function') disposeHooks.push(result)

  return { cards }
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
