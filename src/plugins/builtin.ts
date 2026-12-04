import type { PluginModule } from '../lib/plugin-api'
import type { CardSpec } from '../lib/grid'

/**
 * 内置插件：代码随宿主打包，不走磁盘扫描与 blob 加载。
 * 除此之外与第三方插件完全同构——同一个 `CardSpec`、同一个 `PluginModule`。
 *
 * 现在宿主不自带任何插件：番茄钟、随手记、天气都在 `plugins/` 下，走安装流程。
 * 机制保留有两个原因：`plugin-runtime` 的单测靠它注入现成模块；将来真要内置
 * 插件时不用再把这条路径补一遍。
 *
 * `module` 缺省表示"只声明卡片、没有可执行代码"，卡片里由宿主画标题
 * （插件加载失败时的降级路径，见 CardHost）。
 */
export interface BuiltinPlugin {
  id: string
  name: string
  version: string
  cards: CardSpec[]
  module?: PluginModule
}

export const BUILTIN_PLUGINS: BuiltinPlugin[] = []
