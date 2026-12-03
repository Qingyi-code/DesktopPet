import type { CommandEntry, CommandService } from '../lib/plugin-api'

export interface CommandRegistry extends CommandService {
  /** `id` 对应清单里 `contributes.commands[].id`，空 id 直接忽略 */
  register(pluginId: string, id: string, run: () => void | Promise<void>): void
  /** 插件卸载时调：命令随插件一起消失，不留下调不通的入口 */
  unregisterPlugin(pluginId: string): void
  /** 窗口重载 / 目录重扫时调：注册表跟着激活缓存一起清空 */
  clear(): void
  onWarning(cb: (message: string) => void): () => void
}

interface StoredCommand extends CommandEntry {
  run: () => void | Promise<void>
}

/**
 * 命令注册表是进程内的，一个面板窗口一份。id 必须写成 `pluginId:commandId`（§8.5）。
 * 清单里声明的命令只是"打算有"，这里注册的才是真能跑的——两者分开，避免入口点开报错。
 */
export function createCommandRegistry(): CommandRegistry {
  const commands = new Map<string, StoredCommand>()
  const warningSubscribers = new Set<(message: string) => void>()

  const warn = (message: string): void => {
    console.warn(`[commands] ${message}`)
    for (const cb of warningSubscribers) {
      try {
        cb(message)
      } catch (err) {
        console.error('[commands] warning 回调抛错', err)
      }
    }
  }

  return {
    register(pluginId, id, run) {
      if (!id) {
        warn(`${pluginId} 注册了空命令 id，已忽略`)
        return
      }
      const fullId = `${pluginId}:${id}`
      if (commands.has(fullId)) {
        warn(`${fullId} 重复注册，后一个覆盖前一个`)
      }
      commands.set(fullId, { pluginId, id, title: id, run })
    },

    async run(fullId) {
      const command = commands.get(fullId)
      if (!command) throw new Error(`命令未注册：${fullId}`)
      await command.run()
    },

    list() {
      return [...commands.values()].map(({ pluginId, id, title }) => ({ pluginId, id, title }))
    },

    clear() {
      commands.clear()
    },

    unregisterPlugin(pluginId) {
      for (const [fullId, command] of [...commands]) {
        if (command.pluginId === pluginId) commands.delete(fullId)
      }
    },

    onWarning(cb) {
      warningSubscribers.add(cb)
      return () => warningSubscribers.delete(cb)
    },
  }
}
