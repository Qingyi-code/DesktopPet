import type { PluginModule } from '../lib/plugin-api'
import type { CardSpec } from '../lib/grid'
import { DEMO_CARDS } from '../lib/demo-cards'
import { POMODORO_CARD, pomodoroPlugin } from './pomodoro'

/**
 * 内置插件：代码随宿主打包，不走磁盘扫描与 blob 加载。
 * 除此之外与第三方插件完全同构——同一个 `CardSpec`、同一个 `PluginModule`。
 *
 * `module` 缺省表示"只声明卡片、没有可执行代码"，卡片里由宿主画标题
 * （现有 4 张示例卡就是这条路，也是插件加载失败时的降级路径）。
 */
export interface BuiltinPlugin {
  id: string
  name: string
  version: string
  cards: CardSpec[]
  module?: PluginModule
}

export const BUILTIN_PLUGINS: BuiltinPlugin[] = [
  {
    id: 'builtin.samples',
    name: '内置示例',
    version: '0.1.0',
    cards: DEMO_CARDS,
  },
  {
    id: 'builtin.focus',
    name: '专注',
    version: '0.1.0',
    cards: [POMODORO_CARD],
    module: pomodoroPlugin,
  },
]
