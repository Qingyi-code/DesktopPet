import type { CardSpec } from './grid'

/**
 * 内置示例卡。它们没有 `CardModule`，卡片里由宿主画标题——这条降级路径必须一直留着，
 * 插件加载失败时也走它。
 *
 * `key` 保持 `demo.clock` 这类老格式：已经存进用户 `layout.json` 的键不能变，
 * 变了整批卡片会被当成未知卡片回落成 1×1。
 */
export const DEMO_CARDS: CardSpec[] = [
  {
    key: 'demo.clock',
    cardId: 'clock',
    title: '时钟',
    pluginId: 'demo.time',
    pluginName: '时间与天气',
    defaultSizeId: 'medium',
    sizes: [
      { id: 'small', w: 1, h: 1, label: '小' },
      { id: 'medium', w: 2, h: 2, label: '中' },
      { id: 'large', w: 3, h: 3, label: '大' },
    ],
  },
  {
    key: 'demo.weather',
    cardId: 'weather',
    title: '天气',
    pluginId: 'demo.time',
    pluginName: '时间与天气',
    defaultSizeId: 'wide',
    sizes: [
      { id: 'wide', w: 2, h: 1, label: '宽' },
      { id: 'tall', w: 2, h: 3, label: '高' },
    ],
  },
  {
    key: 'demo.todo',
    cardId: 'todo',
    title: '待办',
    pluginId: 'demo.notes',
    pluginName: '清单与便签',
    defaultSizeId: 'medium',
    sizes: [
      { id: 'medium', w: 2, h: 2, label: '中' },
      { id: 'large', w: 4, h: 3, label: '大' },
    ],
  },
  {
    key: 'demo.note',
    cardId: 'note',
    title: '便签',
    pluginId: 'demo.notes',
    pluginName: '清单与便签',
    defaultSizeId: 'small',
    sizes: [
      { id: 'small', w: 1, h: 1, label: '小' },
      { id: 'medium', w: 2, h: 1, label: '中' },
      { id: 'large', w: 2, h: 2, label: '大' },
    ],
  },
]
