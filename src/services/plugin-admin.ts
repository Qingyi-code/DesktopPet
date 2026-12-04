import { invoke } from '@tauri-apps/api/core'
import type { ScannedPlugin } from './plugin-registry'
import type { Settings } from './settings'

/** 插件目录发生变化时广播；普通设置变更不该重建激活缓存与命令注册表 */
export const PLUGINS_CHANGED_EVENT = 'dp://plugins-changed'

export interface InstalledPlugin {
  id: string
  name: string
  version: string
  cardCount: number
  enabled: boolean
  error: string | null
}

type Invoker = (command: string, args?: unknown) => Promise<unknown>

/**
 * 目录名当兜底 id：清单坏掉的插件也得能被用户看见并卸载，
 * 否则它只会一直占着一个"看不见的位置"。
 */
function fallbackId(dir: string): string {
  const parts = dir.split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] ?? dir
}

export function listPlugins(models: ScannedPlugin[], disabled: string[]): InstalledPlugin[] {
  const off = new Set(disabled)
  return models.map((entry) => {
    const id = entry.manifest?.id ?? fallbackId(entry.dir)
    return {
      id,
      name: entry.manifest?.name ?? id,
      version: entry.manifest?.version ?? '0.0.0',
      cardCount: entry.manifest?.contributes?.cards?.length ?? 0,
      enabled: !off.has(id),
      error: entry.error,
    }
  })
}

/** 返回新的 Settings，不改传入对象；重复禁用不会往数组里塞第二份 */
export function togglePlugin(current: Settings, pluginId: string, enabled: boolean): Settings {
  const disabled = current.plugins.disabled.filter((id) => id !== pluginId)
  if (!enabled) disabled.push(pluginId)
  return { ...current, plugins: { ...current.plugins, disabled } }
}

export async function uninstallPlugin(
  pluginId: string,
  deps: { invokeFn?: Invoker; onRemoved?: (pluginId: string) => void | Promise<void> } = {}
): Promise<void> {
  await (deps.invokeFn ?? (invoke as Invoker))('plugin_uninstall', { pluginId })
  await deps.onRemoved?.(pluginId)
}

export interface InstallOutcome {
  id: string
  /** 覆盖了同 id 的旧版本时为 true，设置页据此说"更新"而不是"安装" */
  replaced: boolean
}

/** 目录选择框在 Rust 侧弹；用户取消时后端返回 Err("已取消") */
export async function installPlugin(deps: { invokeFn?: Invoker } = {}): Promise<InstallOutcome> {
  return (await (deps.invokeFn ?? (invoke as Invoker))('plugin_install')) as InstallOutcome
}

export function installMessage(outcome: InstallOutcome): string {
  return outcome.replaced
    ? `已更新 ${outcome.id}，回面板即可看到新行为`
    : `已安装 ${outcome.id}，回面板添加卡片`
}
