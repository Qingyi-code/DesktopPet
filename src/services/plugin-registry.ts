import { invoke } from '@tauri-apps/api/core'
import type { CardSpec, CardWindow, SizeSpec } from '../lib/grid'
import { DEFAULT_CARD_WINDOW, CARD_CONTENT_COLS } from '../lib/grid'
import type { PluginModule } from '../lib/plugin-api'
import { BUILTIN_PLUGINS } from '../plugins/builtin'

/** Rust 侧 `plugins::Manifest` 的镜像。字段名与清单 JSON 一致（camelCase） */
export interface PluginManifest {
  id: string
  name: string
  version?: string
  main?: string
  engines?: { pet?: string }
  contributes?: { cards?: ManifestCardDecl[]; commands?: ManifestCommandDecl[] }
}

export interface ManifestWindowDecl {
  defaultWidth?: number
  defaultHeight?: number
  minWidth?: number
  minHeight?: number
}

export interface ManifestCommandDecl {
  id: string
  title?: string
}

export interface ManifestCardDecl {
  id: string
  title: string
  defaultSize?: string
  sizes: SizeSpec[]
  window?: ManifestWindowDecl
}

/** Rust 侧 `ScannedPlugin` 的镜像 */
export interface ScannedPlugin {
  dir: string
  manifest: PluginManifest | null
  warnings: string[]
  error: string | null
}

/** 清单里声明的命令：只是"打算有"，真正能跑的以 registerCommand 为准 */
export interface CommandSpec {
  pluginId: string
  id: string
  title: string
}

export interface PluginCatalog {
  cards: CardSpec[]
  commands: CommandSpec[]
  /** pluginId → 内置模块。磁盘插件不在这里，它们要现读源码 */
  builtinModules: Map<string, PluginModule>
  versions: Map<string, string>
  /** 需要走 `read_plugin_source` 的插件 id */
  filePluginIds: Set<string>
  /** 扫描期的告警：坏插件、被跳过的重名插件等。面板只 console，不弹窗 */
  warnings: string[]
}

function positiveInt(value: number | undefined): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  const rounded = Math.trunc(value)
  return rounded > 0 ? rounded : undefined
}

/**
 * 清单声明 → 实际窗口尺寸。**先夹取再交给窗口创建**：等窗口显示出来再纠正，
 * 用户会先看到一个比最小尺寸还小的窗口再看着它跳一下。
 */
export function normalizeCardWindow(decl?: ManifestWindowDecl): CardWindow | undefined {
  if (!decl) return undefined
  const hasAny =
    decl.defaultWidth !== undefined ||
    decl.defaultHeight !== undefined ||
    decl.minWidth !== undefined ||
    decl.minHeight !== undefined
  if (!hasAny) return undefined

  const minWidth = positiveInt(decl.minWidth) ?? DEFAULT_CARD_WINDOW.minWidth
  const minHeight = positiveInt(decl.minHeight) ?? DEFAULT_CARD_WINDOW.minHeight
  return {
    width: Math.max(positiveInt(decl.defaultWidth) ?? DEFAULT_CARD_WINDOW.width, minWidth),
    height: Math.max(positiveInt(decl.defaultHeight) ?? DEFAULT_CARD_WINDOW.height, minHeight),
    minWidth,
    minHeight,
  }
}

function normalizeSizes(sizes: SizeSpec[]): SizeSpec[] {
  return sizes
    .map((size) => ({
      id: size.id,
      // 组件内部栅格固定 8 列，超过会横穿整个网格，夹住（§8.3.2 落位规则第 5 条）
      w: Math.min(Math.max(1, Math.trunc(size.w) || 1), CARD_CONTENT_COLS),
      h: Math.max(1, Math.trunc(size.h) || 1),
      label: size.label,
    }))
    .filter((size) => size.id !== '')
}

/**
 * 清单 → 面板认识的卡片。纯函数：Rust 已经校验过一遍，这里再做能保证面板不炸的兜底。
 * 没有可用档位的卡片直接丢弃——渲染一张查不到 `w/h` 的卡片没有意义。
 */
export function manifestToCards(manifest: PluginManifest): CardSpec[] {
  const decls = manifest.contributes?.cards ?? []
  const cards: CardSpec[] = []

  for (const decl of decls) {
    if (!decl.id) continue
    const sizes = normalizeSizes(decl.sizes ?? [])
    if (sizes.length === 0) continue

    const defaultSizeId =
      decl.defaultSize && sizes.some((size) => size.id === decl.defaultSize)
        ? decl.defaultSize
        : sizes[0].id

    cards.push({
      key: `${manifest.id}:${decl.id}`,
      cardId: decl.id,
      title: decl.title || decl.id,
      pluginId: manifest.id,
      pluginName: manifest.name || manifest.id,
      defaultSizeId,
      sizes,
      window: normalizeCardWindow(decl.window),
    })
  }

  return cards
}

function emptyCatalog(): PluginCatalog {
  return {
    cards: [],
    commands: [],
    builtinModules: new Map(),
    versions: new Map(),
    filePluginIds: new Set(),
    warnings: [],
  }
}

/**
 * 内置插件先注册，磁盘插件同 id 时让位——否则用户放一个同 id 的插件进来，
 * 就会顶掉宿主自带的卡片，布局里的实例瞬间变成未知卡片。
 */
function registerBuiltins(catalog: PluginCatalog): void {
  for (const plugin of BUILTIN_PLUGINS) {
    catalog.versions.set(plugin.id, plugin.version)
    if (plugin.module) {
      catalog.builtinModules.set(plugin.id, plugin.module)
      // 卡片按 card.pluginId 分组，示例卡的前缀与内置插件 id 并不一致，两种键都登记
      for (const card of plugin.cards) {
        catalog.builtinModules.set(card.pluginId, plugin.module)
      }
    }
    catalog.cards.push(...plugin.cards)
  }
}

/** 禁用是设置页的开关：连声明的命令一起去掉，别留下点不开的入口 */
export function applyDisabled(catalog: PluginCatalog, disabled: string[]): PluginCatalog {
  const off = new Set(disabled)
  if (off.size === 0) return catalog

  const without = <T>(map: Map<string, T>): Map<string, T> =>
    new Map([...map].filter(([id]) => !off.has(id)))

  return {
    ...catalog,
    cards: catalog.cards.filter((card) => !off.has(card.pluginId)),
    commands: catalog.commands.filter((command) => !off.has(command.pluginId)),
    builtinModules: without(catalog.builtinModules),
    versions: without(catalog.versions),
    filePluginIds: new Set([...catalog.filePluginIds].filter((id) => !off.has(id))),
  }
}

export async function loadPluginCatalog(disabled: string[] = []): Promise<PluginCatalog> {
  const catalog = emptyCatalog()
  registerBuiltins(catalog)

  let scanned: ScannedPlugin[]
  try {
    scanned = await invoke<ScannedPlugin[]>('list_plugins')
  } catch (err) {
    // 非 Tauri 环境（浏览器里跑 vite）拿不到命令，退回只有内置插件的状态
    catalog.warnings.push(`读取插件目录失败：${String(err)}`)
    return applyDisabled(catalog, disabled)
  }

  const off = new Set(disabled)
  const taken = new Set(catalog.cards.map((card) => card.pluginId))

  for (const entry of scanned) {
    if (entry.error || !entry.manifest) {
      catalog.warnings.push(`${entry.dir}：${entry.error ?? '清单为空'}`)
      continue
    }
    for (const warning of entry.warnings) {
      catalog.warnings.push(`${entry.dir}：${warning}`)
    }

    const manifest = entry.manifest
    if (taken.has(manifest.id)) {
      catalog.warnings.push(`${entry.dir}：插件 id 与已有插件重复，已跳过`)
      continue
    }

    const cards = manifestToCards(manifest)
    if (cards.length === 0) {
      catalog.warnings.push(`${entry.dir}：没有可用的组件声明，已跳过`)
      continue
    }

    taken.add(manifest.id)
    catalog.filePluginIds.add(manifest.id)
    catalog.versions.set(manifest.id, manifest.version ?? '0.0.0')
    if (off.has(manifest.id)) {
      taken.delete(manifest.id)
      continue
    }
    catalog.cards.push(...cards)
    for (const command of manifest.contributes?.commands ?? []) {
      if (!command.id) continue
      catalog.commands.push({
        pluginId: manifest.id,
        id: command.id,
        title: command.title ?? command.id,
      })
    }
  }

  return applyDisabled(catalog, disabled)
}
