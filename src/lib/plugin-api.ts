/**
 * 插件与宿主之间的唯一契约。只有类型，没有实现——第三方照着这份文件写插件，
 * 宿主改实现不该改到这里（改了就是破坏性变更，得靠 `engines.pet` 挡）。
 *
 * `services` 在插件级有 `events` / `pet` / `notify` / `commands` / `llm` /
 * `sharedStorage`，卡片级另加 `storage` / `files`。没有 audio——不加占位字段，
 * 占位会让人以为音频控制了。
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
  /** 读宿主 token 的实际色值，如 `--md-sys-color-primary` → `#495d92`。拿不到返回空串 */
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

/**
 * 插件存储（§8.5.2）。作用域绑在对象上，不绑在 key 上：
 * 实例级自动带 `instanceId`，插件级（`sharedStorage`）不带。
 */
export interface Storage {
  /** 无此 key 时返回 `undefined`。存 `null` 读回来也是 `undefined`，别拿 null 当哨兵 */
  get<T = unknown>(key: string): Promise<T | undefined>
  /** 值必须可 JSON 序列化；传 `undefined` 等价于删除 */
  set(key: string, value: unknown): Promise<void>
  remove(key: string): Promise<void>
  keys(): Promise<string[]>
  clear(): Promise<void>
}

/** 已复制进插件私有目录的文件（§8.5.3） */
export interface PickedFile {
  name: string
  size: number
  mime: string
  url: string
}

export interface FileEntry {
  name: string
  size: number
}

export interface FileUsage {
  bytes: number
  limitBytes: number
  fileCount: number
}

/**
 * 媒体文件服务。`name` 由宿主生成，插件必须把它原样存进 storage；
 * 自己拼文件名的会被当成"未引用"，清理时删掉（§8.5.3）。
 */
export interface FileService {
  pick(opts?: { accept?: string[]; multiple?: boolean }): Promise<PickedFile[]>
  save(blob: Blob, opts?: { ext?: string }): Promise<PickedFile>
  /** 同步给 `<img src>` / `<video src>`；未初始化或路径越界时是空串 */
  url(name: string): string
  list(): Promise<FileEntry[]>
  remove(name: string): Promise<void>
  usage(): Promise<FileUsage>
}

/** 窗口内事件总线（§8.5）。跨窗口只能走 `pet` 或宿主事件；`commands` 也不跨窗口 */
export interface EventBus {
  on(channel: string, cb: (payload: unknown) => void): () => void
  off(channel: string, cb: (payload: unknown) => void): void
  emit(channel: string, payload?: unknown): void
}

/** 驱动宠物窗口。返回"已发出"，不是"用户看到了" */
export interface PetService {
  play(state: string): Promise<void>
  say(text: string, ms?: number): Promise<void>
}

export interface CommandEntry {
  pluginId: string
  id: string
  /** 显示用标题，缺省与 id 相同 */
  title: string
}

/** 执行插件注册过的命令。id 必须写成 `pluginId:commandId` */
export interface CommandService {
  run(id: string): Promise<void>
  list(): CommandEntry[]
}

/** 系统通知。返回 `false` 表示没送达（无权限/平台不支持），不是异常 */
export type Notifier = (opts: { title: string; body: string }) => Promise<boolean>

export type LlmRole = 'system' | 'user' | 'assistant'

/** 思考等级；`off` 表示不带推理参数 */
export type LlmThinking = 'off' | 'low' | 'medium' | 'high'

/** 模型类型，决定由哪种适配器发请求 */
export type LlmModelType = 'openai' | 'shijiang'

export interface LlmModelCapabilities {
  /** 逐段吐字 */
  streaming: boolean
  /** 能按条数裁历史 */
  context: boolean
  /** 能带图 */
  images: boolean
  /** 可用档位；空数组表示不支持思考参数 */
  thinking: LlmThinking[]
}

/** 只暴露安全字段：插件能看到名字与能力，拿不到地址和 Key */
export interface LlmModelInfo {
  /** 稳定 id，插件用它指定模型 */
  id: string
  /** 展示名，用户可改 */
  name: string
  type: LlmModelType
  /** 是否为设置里使用中的那条 */
  active: boolean
  capabilities: LlmModelCapabilities
}

/** 一条消息里的一个分片：文字，或一张 base64/远程地址的图片 */
export type LlmContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

export interface LlmMessage {
  role: LlmRole
  /** 纯文字用字符串；带图时用分片数组，顺序即模型看到的顺序 */
  content: string | LlmContentPart[]
}

export interface LlmRequest {
  messages: LlmMessage[]
  /** 缺省用设置里那条模型的服务商模型名 */
  model?: string
  /** 指定设置里的某条模型；缺省用使用中的那条 */
  modelId?: string
  temperature?: number
  maxTokens?: number
  /** 思考等级；模型不支持时被忽略，不报错 */
  thinking?: LlmThinking
  /** 保留多少条非 system 历史（不含最后一条）；0 = 只发最后一条 */
  contextMessages?: number
}

export type LlmErrorCode = 'config' | 'auth' | 'rate-limit' | 'network' | 'aborted' | 'server'

/** 抛出的对象是 Error，额外带 `code`；插件按 `code` 分支，不要 `instanceof` */
export interface LlmError extends Error {
  code: LlmErrorCode
  status?: number
}

/**
 * 用户配置的模型服务。Key 由用户填在设置里，插件拿不到也无需知道；
 * 调用会消耗用户额度，别在渲染循环里反复调。
 */
export interface LlmService {
  /** 流式：逐段吐文本；`break` 即中断并让 Rust 放弃连接 */
  chat(req: LlmRequest): AsyncIterable<string>
  /** 非流式：一次拿全文 */
  complete(req: LlmRequest): Promise<string>
  /** 设置里可用的模型；不含地址与 Key */
  listModels(): Promise<LlmModelInfo[]>
}

/** 插件级、实例级都能用的服务集合 */
export interface PluginServices {
  events: EventBus
  pet: PetService
  notify: Notifier
  commands: CommandService
  /** 用户在设置里配置的模型服务；Key 由宿主持有，插件拿不到 */
  llm: LlmService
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
  /** `storage` 已绑定本实例，作者不需要也不应该传 instanceId */
  services: PluginServices & { storage: Storage; sharedStorage: Storage; files: FileService }
  /** 插件目录内资源的 URL。越界路径返回空串，插件自己决定怎么降级 */
  asset(path: string): string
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
  /** 注册一条可执行命令；`id` 对应清单 `contributes.commands[].id` */
  registerCommand(id: string, run: () => void | Promise<void>): void
  /** 唯独没有 `storage`：它必须绑 instanceId，只在 CardContext 上 */
  services: PluginServices & { sharedStorage: Storage }
  log: Logger
  onDispose(fn: () => void): void
}

export interface PluginModule {
  activate(ctx: PluginContext): void | (() => void) | Promise<void>
}
