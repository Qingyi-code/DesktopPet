/**
 * 插件与宿主之间的唯一契约。只有类型，没有实现——第三方照着这份文件写插件，
 * 宿主改实现不该改到这里（改了就是破坏性变更，得靠 `engines.pet` 挡）。
 *
 * 本期（M4 Phase A）刻意不含 `services` 与 `requestExpand()`：
 * 前者属于 M5 服务层，后者属于 Phase B 组件窗口。少一个真字段，
 * 好过一个"内存版 storage"让人以为数据存住了。
 */

export interface CardSize {
  /** 当前档位 id，插件用它决定渲染哪一套版式 */
  sizeId: string
  /** 内容区 CSS 像素，与网格单位无关 */
  width: number
  height: number
  /** 占了几列（1–8） */
  cols: number
  /** 占了几行（无上限） */
  rows: number
}

export interface ExpandOptions {
  width?: number
  height?: number
  title?: string
}

export type ExpandResult =
  | { ok: true }
  | { ok: false; reason: 'not-supported' | 'too-many-windows' | 'failed' }

export interface ThemeAccess {
  /** 读宿主 token 的实际色值，如 `--dp-color-primary` → `#8AB4F8`。拿不到返回空串 */
  getColor(token: string): string
  scheme(): 'light' | 'dark'
  /** 明暗或主题变化时触发，供 canvas 重绘。返回取消订阅 */
  onChange(cb: () => void): () => void
}

export interface Logger {
  debug(message: string, ...rest: unknown[]): void
  info(message: string, ...rest: unknown[]): void
  warn(message: string, ...rest: unknown[]): void
  error(message: string, ...rest: unknown[]): void
}

/** `mount()` 收到的：一个卡片实例一份 */
export interface CardContext {
  pluginId: string
  cardId: string
  /** 同一 cardId 可出现多次，靠它区分实例 */
  instanceId: string
  /** 同 cardId 实例的序号，从 0 开始 */
  instanceIndex: number
  /** mount 时的尺寸，之后由 onResize 推送新值 */
  size: CardSize
  onResize(cb: (size: CardSize) => void): () => void
  theme: ThemeAccess
  log: Logger
  /**
   * 请求把本卡片转移到独立窗口（§8.1）。返回的是"请求已被受理"，
   * 不是"用户已经看到"——窗口创建是异步的，别在这之后立刻假设自己变大了。
   */
  requestExpand(opts?: ExpandOptions): Promise<ExpandResult>
  /** 当前 mount 是否发生在组件窗口里。只读，插件不能自己宣称已开窗 */
  readonly isExpanded: boolean
  /** 窗口开/关时触发，供插件调整版式。返回取消订阅 */
  onExpandChanged(cb: (expanded: boolean) => void): () => void
  /** 实例销毁时触发（删除卡片、面板关闭、切档重建） */
  onDispose(fn: () => void): void
}

export interface CardModule {
  /** 返回值或返回的函数都行，用于清理定时器与订阅 */
  mount(el: HTMLElement, ctx: CardContext): void | (() => void)
}

/** `activate()` 收到的：一个插件一份，全插件只跑一次 */
export interface PluginContext {
  pluginId: string
  version: string
  /**
   * 登记一个组件类型。`id` 对应清单里 `contributes.cards[].id`，
   * 不是 instanceId——同一类型可以被挂载多次。
   */
  registerCard(id: string, card: CardModule): void
  log: Logger
  onDispose(fn: () => void): void
}

export interface PluginModule {
  activate(ctx: PluginContext): void | (() => void) | Promise<void>
}
