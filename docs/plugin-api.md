# 插件 API 参考

这份文档逐成员说明 `src/lib/plugin-api.ts` 里的契约。契约只有类型、没有实现；宿主改了实现不该改这里，改了这里就是破坏性变更。教程见 [`docs/plugin-guide.md`](plugin-guide.md)。

三句话概括：

- 一个插件只有一个入口文件，导出 `activate(ctx)`；`activate` 里用 `ctx.registerCard(id, { mount })` 登记组件类型。
- 插件级的东西（命令、插件级存储、宠物、通知）在 `activate` 里拿；卡片级的东西（实例存储、文件、尺寸、主题）在 `mount(el, ctx)` 里拿。
- 所有 `services` 都是普通对象，没有沙箱、没有权限弹窗，拿到的能力就是能用的能力。

## 生命周期与调用次数

宿主把 `manifest.main`（缺省 `index.js`）的源码读成一个 blob 模块再 `import()`，所以入口必须是**单文件原生 ESM**：不能有顶层 `import`，`import 'vue'` 会直接失败，框架要自己打进产物。

| 阶段 | 次数 | 说明 |
| --- | --- | --- |
| 模块加载 | 每个 webview 一次 | 只认命名导出 `activate`，或 `export default { activate }`；两者都没有就是坏插件，卡片显示失败与重试按钮 |
| `activate(ctx)` | 每个 webview 一次 | 面板窗口一次，每个独立卡片窗口各一次；同一窗口里多张卡片同时挂载时，第二次会等第一次跑完，不会激活两遍 |
| `ctx.registerCard(id, module)` | 每个卡片类型一次 | 重复登记同 id：后一个覆盖前一个 |
| `module.mount(el, ctx)` | 每个卡片实例一次 | 删除卡片、关闭独立窗口时卸载 |

"每个 webview 一次"是这一节最要紧的一句：面板与每个独立卡片窗口是两个（多个）webview，各自重新加载插件源码、各自跑一遍 `activate`，也就各自持有自己的闭包、[事件总线](#events)和命令注册表。**跨窗口要共享的状态放 `sharedStorage`，不要指望 `activate` 里的变量在窗口之间同步。**

`activate` 的返回值如果是函数，会被当作插件级清理函数收下；`ctx.onDispose(fn)` 同理。当前宿主没有"卸载某个插件"的时机（插件随面板窗口存活），**这些回调不会被调用**——要清理定时器、订阅，写在 `mount` 返回的函数里。

`activate` 抛错或返回的 Promise reject 时，该插件的所有卡片显示失败原因（截断到 120 字符）与"重试"按钮；重试会丢掉激活缓存重新跑一遍 `activate`。

## PluginContext

`activate(ctx)` 收到的对象，一个插件一份。

| 成员 | 签名 | 语义 |
| --- | --- | --- |
| `pluginId` | `string` | 清单里的 `id`，同时是存储与文件目录的命名空间 |
| `version` | `string` | 清单里的 `version`，没写就是 `'0.0.0'` |
| `registerCard` | `(id: string, card: CardModule) => void` | `id` 对应清单 `contributes.cards[].id`；空 id 打一条警告后忽略 |
| `registerCommand` | `(id: string, run: () => void \| Promise<void>) => void` | 注册成 `pluginId:id`；空 id 忽略，重复注册后一个覆盖前一个并打警告 |
| `services` | `PluginServices & { sharedStorage: Storage }` | 见下：`events` / `pet` / `notify` / `commands` / `sharedStorage`。**没有 `storage`**——实例存储必须绑 `instanceId`，只能在 `CardContext` 上拿 |
| `log` | `Logger` | 带 `[pluginId]` 前缀写控制台 |
| `onDispose` | `(fn: () => void) => void` | 登记插件级清理；当前不会被调用（见上节） |

`CardModule` 只有一个成员：

```js
ctx.registerCard('timer', {
  // el 是一张已挂到 DOM 的空 div；返回函数用于清理
  mount(el, ctx) {
    const id = setInterval(() => { /* … */ }, 1000)
    return () => clearInterval(id)
  },
})
```

`mount` 的返回值可以是 `undefined`，也可以是清理函数；清理函数在实例销毁时调用一次。

## CardContext

`mount(el, ctx)` 收到的对象，一个卡片实例一份。

| 成员 | 签名 | 语义 |
| --- | --- | --- |
| `pluginId` | `string` | 同 `PluginContext.pluginId` |
| `cardId` | `string` | 清单里 `contributes.cards[].id` |
| `instanceId` | `string` | 形如 `inst_1a2b3c4d`。同一张卡片类型可以加多份，靠它区分；删除后重新添加会换新值 |
| `instanceIndex` | `number` | 同 `cardId` 实例的序号，从 0 开始，按布局顺序 |
| `size` | `CardSize` | 见下。**同一个对象原地更新**，`mount` 时存下引用即可一直读到最新值 |
| `onResize` | `(cb: (size: CardSize) => void) => () => void` | 尺寸变化时回调，返回取消订阅；回调抛错被宿主捕获并记 `error` 日志 |
| `theme` | `ThemeAccess` | 见 [ThemeAccess](#theme) |
| `services` | `PluginServices & { storage, sharedStorage, files }` | 比插件级多 `storage`（绑本实例）与 `files`（绑本实例） |
| `asset` | `(path: string) => string` | 插件目录内资源的 URL，同步返回；路径越界（绝对路径、`..`、反斜杠）或宿主未就绪时返回空串并打一条 `warn` |
| `log` | `Logger` | 带 `[pluginId:cardId]` 前缀写控制台 |
| `requestExpand` | `(opts?: ExpandOptions) => Promise<ExpandResult>` | 请求把本卡片挪进独立窗口，见下 |
| `isExpanded` | `readonly boolean` | 当前 `mount` 是否发生在独立窗口里。只读，插件不能自己宣称已开窗 |
| `onExpandChanged` | `(cb: (expanded: boolean) => void) => () => void` | 开/关窗口时回调，返回取消订阅 |
| `onDispose` | `(fn: () => void) => void` | 实例销毁时调用；与 `mount` 返回函数等价，两者都支持 |

`CardSize`：

```ts
interface CardSize {
  sizeId: string   // 当前档位 id，如 'small'
  width: number    // 内容区 CSS 像素，实测值
  height: number
  cols: number     // 占几列（1–8）
  rows: number
}
```

`width` / `height` 是 ResizeObserver 实测的像素值，面板窗口变宽、网格列宽变化时它们会变，`sizeId` / `cols` / `rows` 不变。**版式按 `sizeId` 分支，不要按像素断点**。

`requestExpand`：

```js
const result = await card.requestExpand({ width: 480, height: 360, title: '番茄钟' })
if (!result.ok) {
  // 'not-supported'：这张卡片的清单里没有 window 声明（写 window: {} 也算没有），
  //                  或宿主没接窗口管理器
  // 'too-many-windows'：同时打开的卡片窗口到达上限
  // 'failed'：创建失败
}
```

**要能开窗，清单里必须给这张卡片写 `window`**（四个字段写一个就够）；没写时永远是 `not-supported`。

返回 `{ ok: true }` 只代表请求被受理：已经在这个实例的独立窗口里时，它只做聚焦；窗口创建是异步的，`isExpanded` 与 `onExpandChanged` 才是事实。

## Storage

`CardContext.services.storage`（实例级）与 `PluginContext.services.sharedStorage` / `CardContext.services.sharedStorage`（插件级）是同一套接口，区别只在作用域：

- `storage` 的作用域已绑当前 `instanceId`，同一 key 在不同实例里指向不同位置；作者不需要也不应该传 `instanceId`。
- `sharedStorage` 不带实例，同一插件的所有卡片、所有实例共用一份，会串——插件自己要加 key 前缀约定。

| 方法 | 签名 | 语义 |
| --- | --- | --- |
| `get` | `<T = unknown>(key: string) => Promise<T \| undefined>` | 没有这个 key 返回 `undefined`；**存过 `null` 读回来也是 `undefined`**，别拿 `null` 当哨兵 |
| `set` | `(key: string, value: unknown) => Promise<void>` | 值必须可 JSON 序列化；传 `undefined` 等价于删除。序列化失败（循环引用等）抛错，错误信息里带 key |
| `remove` | `(key: string) => Promise<void>` | 删一个 key，不存在也算成功 |
| `keys` | `() => Promise<string[]>` | 当前作用域的所有 key |
| `clear` | `() => Promise<void>` | 清空当前作用域，不影响另一作用域 |

配额（宿主强制，超了抛 `QUOTA_EXCEEDED`）：

- 单值 256 KB —— 二进制不要进 storage，走 [`files`](#files)。
- 同一插件的所有实例 + 共享合计 1 MB。

写入由 Rust 侧落盘并做 400ms 防抖（一直写时最多等 3 秒），所以 `set` 的 Promise 完成不代表已经写进磁盘，但之后 `get` 一定读得到。插件被卸载后迟到的写入会被拒绝（`GONE: 插件已卸载`），不会把刚删掉的数据目录建回来。

<a id="files"></a>
## FileService

`CardContext.services.files`，绑当前 `instanceId`。文件本体在宿主目录里，插件只拿到文件名与 URL。

| 方法 | 签名 | 语义 |
| --- | --- | --- |
| `pick` | `(opts?: { accept?: string[]; multiple?: boolean }) => Promise<PickedFile[]>` | 弹系统文件选择框，选中的文件被复制进插件私有目录；取消返回空数组 |
| `save` | `(blob: Blob, opts?: { ext?: string }) => Promise<PickedFile>` | 存运行时生成的数据（录音、导出图）；`ext` 缺省从 `blob.type` 推断，推断不出用 `bin` |
| `url` | `(name: string) => string` | **同步**给 `<img src>` / `<video src>` 用；宿主未就绪或文件名越界返回空串 |
| `list` | `() => Promise<FileEntry[]>` | 当前实例的文件清单（`{ name, size }`） |
| `remove` | `(name: string) => Promise<void>` | 删一个文件 |
| `usage` | `() => Promise<FileUsage>` | 整个插件的占用：`{ bytes, limitBytes, fileCount }` |

`PickedFile` 是 `{ name, size, mime, url }`。**文件名由宿主生成**，插件必须把 `name` 原样存进 storage；自己拼文件名的会被当成"未被引用"的文件，清理时删掉。`url()` 遇到 `..`、绝对路径或反斜杠返回空串。

配额：单文件 50 MB，**每个实例 200 MB**（宿主按 `instanceId` 的目录统计，超了抛 `QUOTA_EXCEEDED`）。`usage()` 汇总的是整个插件：`bytes` 是全部实例之和，所以多开几个实例时它可能大于 `limitBytes`。文件名与扩展名不保证与你选的文件一致。

## 其余服务

<a id="events"></a>
### EventBus（`services.events`）

窗口内事件总线，一个 webview 一份。

| 方法 | 签名 |
| --- | --- |
| `on` | `(channel: string, cb: (payload: unknown) => void) => () => void` |
| `off` | `(channel: string, cb: (payload: unknown) => void) => void` |
| `emit` | `(channel: string, payload?: unknown) => void` |

同一插件的所有卡片共用一份（`activate` 时创建），所以同一个窗口里的卡片可以用它互相通信。**不跨窗口**：面板与独立卡片窗口是两个 webview，各有一份总线；跨窗口只能走 [`pet`](#pet) 或宿主事件，命令注册表同样不跨窗口。订阅者抛错会被捕获并记 `error` 日志，不影响其它订阅者；回调里取消订阅不影响本轮派发。

<a id="pet"></a>
### PetService（`services.pet`）

驱动宠物窗口，返回的 Promise 只代表"事件已发出"，不代表用户看到了。

| 方法 | 签名 | 语义 |
| --- | --- | --- |
| `play` | `(state: string) => Promise<void>` | 切到某个宠物状态；状态名由宠物窗口的状态机判定，传错只被丢弃，**不报错** |
| `say` | `(text: string, ms?: number) => Promise<void>` | 在宠物旁边显示一句话，`ms` 缺省 4000 |

<a id="notify"></a>
### Notifier（`services.notify`）

```js
const ok = await ctx.services.notify({ title: '番茄钟', body: '休息一下' })
if (!ok) { /* 没送达 */ }
```

返回 `false` 表示没送达（无权限、平台不支持），此时宿主会在面板里显示一条降级提示；怎么补救（比如在卡片里自己渲染一条）由插件决定。

两种失败**会以 rejection 出现**，不是 `false`：

- 标题超过 120 字符、正文超过 500 字符，宿主直接拒绝（`QUOTA_EXCEEDED`），也不弹降级提示。把用户输入塞进正文前先截断。
- 宿主调用失败（IPC 异常）。

标题与正文都为空时前端直接返回 `false`，同样不发降级提示。

<a id="commands"></a>
### CommandService（`services.commands`）

| 方法 | 签名 | 语义 |
| --- | --- | --- |
| `run` | `(id: string) => Promise<void>` | `id` 必须写成 `'pluginId:commandId'`；未注册时抛 `命令未注册：…` |
| `list` | `() => CommandEntry[]` | 当前窗口里注册过的命令，`{ pluginId, id, title }`，`title` 缺省等于 `id` |

命令是窗口级的注册表：插件调 `registerCommand` 之后，同一个窗口里的任何插件都能 `run` 它。**每个 webview 一份**——面板里注册的命令，在独立卡片窗口里 `run` 会报"命令未注册"；要两边都能用，就在两边各自 `activate` 时都注册（它们本来就会各跑一遍）。宿主界面**没有命令入口**——没有命令面板，也没有宠物右键菜单；清单里的 `contributes.commands` 前端读不到（宿主只解析 `contributes.cards`），命令只有被显式调用才执行。所以命令要配一个卡片按钮之类的触发点，否则用户永远碰不到它。

<a id="llm"></a>
### LlmService（`services.llm`）

用户在「设置 → 模型」里维护一个模型列表，每行一种服务（OpenAI 兼容或诗酱），并指定其中一条为「使用中」。**插件拿不到地址与 Key**，只认下面的请求形状。调用会消耗用户的额度。

| 方法 | 签名 | 语义 |
| --- | --- | --- |
| `listModels` | `() => Promise<LlmModelInfo[]>` | 用户配好的模型，按设置里的顺序；不含地址与 Key |
| `chat` | `(req: LlmRequest) => AsyncIterable<string>` | 流式，逐段吐出文本；`break` 即中断，宿主会掐掉连接 |
| `complete` | `(req: LlmRequest) => Promise<string>` | 非流式，把整段结果一次给你 |

```ts
interface LlmModelInfo {
  id: string          // 稳定 id，传给 modelId
  name: string        // 展示名，用户可改
  type: 'openai' | 'shijiang'
  active: boolean     // 是不是设置里「使用中」的那条
  capabilities: {
    streaming: boolean  // 能不能逐段吐字
    context: boolean    // 能不能按条数裁历史
    images: boolean     // 能不能带图
    thinking: ('off' | 'low' | 'medium' | 'high')[]  // 支持的思考档位，空数组 = 不支持
  }
}

interface LlmRequest {
  messages: { role: 'system' | 'user' | 'assistant'; content: string | LlmContentPart[] }[]
  model?: string        // 覆盖服务商侧的模型名，只有 OpenAI 兼容接口用得到
  modelId?: string      // 用设置里的哪条模型；缺省用「使用中」那条
  temperature?: number
  maxTokens?: number
  thinking?: 'off' | 'low' | 'medium' | 'high'  // 只对 OpenAI 类型生效
  contextMessages?: number  // 保留多少条非 system 历史；0 = 只发最后一条
}
```

```js
const models = await card.services.llm.listModels()
const model = models.find((m) => m.active) ?? models[0]
for await (const piece of card.services.llm.chat({
  messages,
  modelId: model?.id,
  thinking: model?.capabilities.thinking.includes('high') ? 'high' : undefined,
  contextMessages: 10,
})) {
  el.textContent += piece
}
```

**模型与参数怎么生效：**

- `modelId` 不传就用「使用中」那条；传了不存在的 id 抛 `config`。一条模型都没有也抛 `config`。
- `thinking`：`off` 不写进请求体；`low` / `medium` / `high` 映射成 OpenAI 的 `reasoning_effort`。服务端不认这个字段时会返回错误，宿主会**去掉它重试一次**；还失败才按 `server` 抛给你。
- `contextMessages`：数的是非 system 消息；`0` 只发最后一条，`system` 始终保留；裁剪后不会以 `assistant` 开头。模型不支持上下文时忽略它。
- `listModels` 不返回地址与密钥；用户关掉「允许插件调用模型」时它也抛 `config`。

**诗酱（`type: 'shijiang'`）的限制：** 只发最后一条 `user` 消息，只取第一张 `data:` 开头的图片（其余图与 `system` 都丢掉），整段回复一次返回；响应里的 `media` 不在 API 里露出。`thinking` / `contextMessages` / `temperature` 它不认，宿主直接丢掉，不报错。

宿主**不存会话**：历史由插件自己拼 `messages` 传进来。失败时抛 `Error`，额外带 `code`，按 `code` 分支（不要 `instanceof`）：

| `code` | 什么时候 |
| --- | --- |
| `config` | 没有可用的模型、`modelId` 不存在、没配 Key、用户关掉了「允许插件调用模型」、`messages` 为空 |
| `auth` | HTTP 401 / 403，Key 或访问码不对、没权限 |
| `rate-limit` | HTTP 429；诗酱还包括当天额度用完 |
| `network` | 连不上、连接中断 |
| `aborted` | 请求被中断 |
| `server` | 其它 HTTP 错误、返回内容不是预期格式 |

有 HTTP 状态码时 `status` 上会带上。

<a id="theme"></a>
## ThemeAccess

`CardContext.theme`。

| 方法 | 签名 | 语义 |
| --- | --- | --- |
| `getColor` | `(token: string) => string` | 读宿主 token 的实际值。颜色 token 传简写 `'primary'` 会解析到 `--md-sys-color-primary`；`'--dp-color-primary'` 这类旧前缀不再特殊处理，按普通全名查、读不到返回空串；其余 token 必须传 `--` 开头的全名 |
| `scheme` | `() => 'light' \| 'dark'` | 当前生效的明暗（用户强制浅/深色时与系统无关） |
| `onChange` | `(cb: () => void) => () => void` | 明暗或主题变化时触发，供 canvas 重绘；返回取消订阅 |

`onChange` 在换主题、换明暗、以及"跟随系统"时系统切换这三个场景都会触发；同一套主题重复应用不会重复触发。回调里调 `getColor` 拿到的已经是新主题的色值。

宿主当前提供的 token（`src/styles/tokens.css`，共 80 个）：

颜色（41 个 = 37 个 M3 标准角色 + 4 个成功色扩展；值随主题/明暗变化）：

`--md-sys-color-primary`、`--md-sys-color-on-primary`、`--md-sys-color-primary-container`、`--md-sys-color-on-primary-container`、`--md-sys-color-secondary`、`--md-sys-color-on-secondary`、`--md-sys-color-secondary-container`、`--md-sys-color-on-secondary-container`、`--md-sys-color-tertiary`、`--md-sys-color-on-tertiary`、`--md-sys-color-tertiary-container`、`--md-sys-color-on-tertiary-container`、`--md-sys-color-error`、`--md-sys-color-on-error`、`--md-sys-color-error-container`、`--md-sys-color-on-error-container`、`--md-sys-color-background`、`--md-sys-color-on-background`、`--md-sys-color-surface`、`--md-sys-color-on-surface`、`--md-sys-color-surface-variant`、`--md-sys-color-on-surface-variant`、`--md-sys-color-surface-dim`、`--md-sys-color-surface-bright`、`--md-sys-color-surface-container-lowest`、`--md-sys-color-surface-container-low`、`--md-sys-color-surface-container`、`--md-sys-color-surface-container-high`、`--md-sys-color-surface-container-highest`、`--md-sys-color-outline`、`--md-sys-color-outline-variant`、`--md-sys-color-inverse-surface`、`--md-sys-color-inverse-on-surface`、`--md-sys-color-inverse-primary`、`--md-sys-color-shadow`、`--md-sys-color-scrim`、`--md-sys-color-surface-tint`、`--md-sys-color-success`、`--md-sys-color-on-success`、`--md-sys-color-success-container`、`--md-sys-color-on-success-container`

形状（3 个）：

`--dp-shape-radius-sm`、`--dp-shape-radius-md`、`--dp-shape-radius-lg`

字号别名（4 个；值随排版体系升级调整过（2026-12），升级前为 11/12/13/15px）：

| token | 值 | 用途 |
| --- | --- | --- |
| `--dp-font-md` | 16px | 块标题（配 `font-weight: 600`） |
| `--dp-font-sm` | 14px | 正文与控件默认字号 |
| `--dp-font-xs` | 12px | 辅助文字（hint、徽标） |
| `--dp-font-lg` | 14px | 通用强调字号（原"图标按钮字形"已由 `--md-icon-button-icon-size` 接管） |

`--dp-font-*` 是 M3 排版角色的**稳定别名**，新代码请用 `--dp-font-*`；`--md-sys-typescale-*` 可读但数值随宿主排版调整，不是稳定契约（见下）。

间距刻度（6 个；4dp 基线网格，2026-12 新增）：`--dp-space-1: 4px`、`--dp-space-2: 8px`、`--dp-space-3: 12px`、`--dp-space-4: 16px`、`--dp-space-5: 24px`、`--dp-space-6: 32px`。

M3 排版角色（32 个；`body-large/medium/small`、`label-large/medium/small`、`title-medium`、`headline-small` 各带 `-font/-size/-weight/-line-height`，如 `--md-sys-typescale-body-medium-size: 14px`）：**这些变量随宿主排版调整，不是稳定契约**——插件可以读（CSS 里直接 `var(--md-sys-typescale-body-small-size)`），但数值可能变化，需要稳定字号承诺时用上面的 `--dp-font-*` 别名。

CSS 里直接 `var(--md-sys-color-surface)` 即可；`getColor` 的简写只对颜色 token 生效（`getColor('primary')` 等价于 `getColor('--md-sys-color-primary')`），形状、字号与排版 token 要传全名（如 `getColor('--dp-font-sm')`、`getColor('--md-sys-typescale-body-medium-size')`）。

字号 token 是**静态值**：不随主题、明暗变化，也不会触发 `onChange`——字体层级是宿主的固定规范，插件照着用即可，不要自己缓存或监听。

<a id="ui-kit"></a>
## Host UI Kit v1

宿主注册了一组 Material Web Components 标签（UI Kit v1），插件**直接写标签即可**，不需要也不能自己引入 MWC。可用标签共 15 个：

`md-checkbox`、`md-divider`、`md-filled-button`、`md-filter-chip`、`md-icon-button`、`md-list`、`md-list-item`、`md-outlined-button`、`md-outlined-select`、`md-outlined-text-field`、`md-radio`、`md-select-option`、`md-slider`、`md-switch`、`md-text-button`

另有 `md-dialog`，**只给宿主内部使用**，插件不要写。

固定要求（宿主界面按这些约定工作）：

- **禁止** `import '@material/web/...'` 或自行 `customElements.define`：MWC 只由宿主注册一份，插件重复注册会抛 `NotSupportedError` 并让卡片挂载失败。
- `change` 事件不带 `detail`，读值从元素属性上取：`md-switch` 读 `selected`、`md-radio` 读 `checked`、其余读 `value`。
- **`aria-label` 必填**（switch / radio / text-field / select）：MWC 组件是 shadow DOM，`<label>` 包不住它们，没有 `aria-label` 就没有可访问名。
- `md-radio` 用 `id` + `<label for="...">` 提供可见文案，`aria-label` 提供可访问名。
- `md-outlined-select` 在窄容器里弹层可能被裁掉，需要时设 `menu-positioning="fixed"`。
- 从 UI Kit 删除或重命名标签属于**破坏性变更**，按契约变更流程处理。

```html
<md-switch aria-label="置顶"></md-switch>
<md-outlined-text-field aria-label="备注" value=""></md-outlined-text-field>
<md-filled-button>保存</md-filled-button>
```

**运行环境**：插件卡片挂在宿主创建的 **Shadow DOM** 里——CSS 变量（含上列 token）可穿透 shadow 边界继承，插件样式只作用于自己的卡片（选择器不穿透）；MWC 标签在卡片内直接书写即可。

**密度与版本**：宿主对 `--md-filled-button-container-height`、`--md-outlined-button-container-height`、`--md-text-button-container-height`（均 32px）、`--md-outlined-text-field-top-space`、`--md-outlined-text-field-bottom-space`（均 4px）、`--md-icon-button-state-layer-height`、`--md-icon-button-state-layer-width`（均 28px）、`--md-icon-button-icon-size`（16px）、`--md-filter-chip-container-height`（28px）提供紧凑密度，这些值是稳定契约；switch/slider/select/list 等未覆盖的组件按 M3 默认尺寸渲染。组件与 token 清单变更必须升 `engines.pet` 的 minor；宿主按发布纪律执行，不做运行时机器校验。

<a id="日志"></a>
## Logger

`ctx.log.debug / info / warn / error(message, ...rest)`，写法与 `console` 一致。宿主给每条日志加 `[pluginId]` 或 `[pluginId:cardId]` 前缀，只写到 webview 控制台，**不落盘**——用户看不到控制台，需要用户知道的事情用 `notify` 或卡片上的界面。
