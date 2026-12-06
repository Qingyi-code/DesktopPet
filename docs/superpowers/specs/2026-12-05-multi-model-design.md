# 多模型与插件模型选择设计

## 背景与目标

现在设置里只有一组 `llm` 配置（地址、模型名、温度、最大回复、插件总开关），Rust 只认这一份配置和一份 API Key。插件只能调用「用户当前配置的那个模型」，看不到模型列表，也不能控制思考等级或上下文。

这次要解决三件事：

1. 设置里可以维护多个模型，分 OpenAI 兼容和诗酱两种格式。
2. 插件能拿到模型列表、指定模型，并控制思考等级与上下文条数。
3. 聊天插件适配：每条会话记住自己的模型、思考等级、上下文条数，并在输入框上方提供三个紧凑控件。

## 非目标

- 不做诗酱的 `/proactive`、`/shortcuts`、`/client/version`。这次只接 `/chat` 与 `/chat_image`。
- 不展示诗酱响应里的 `media`。契约仍是纯文本流；媒体字段丢弃。
- 不做按插件逐个授权。保留全局「允许插件调用模型」开关。
- 不做系统钥匙串。每模型密钥仍明文存本机文件，Unix 下 `0600`。
- 不做「每个助理一个模型」。模型选择按会话保存，助理仍只负责名字、提示词、头像。
- 不改 OpenAI 的 `max_tokens` / 非流式语义。

## 决策摘要

| 问题 | 决定 |
| --- | --- |
| 插件契约 | 保留 `chat()` 文本流，新增 `listModels()` 与请求参数；不升级成事件流 |
| 诗酱上下文 | 只发最后一条 `user`，丢弃 system 与历史；这是用户选的 A |
| 上下文控制 | `contextMessages` = 保留多少条历史（不含 system 与最后一条），0 = 只发最后一条 |
| 思考等级 | `off/low/medium/high`；OpenAI 类型发 `reasoning_effort`，诗酱忽略 |
| 模型选择 | 设置里有一条「使用中」；插件可覆盖；聊天插件按会话保存 |
| 密钥 | 每模型一条，存 `llm-keys.json`；旧 `llm-key.json` 作为 `default` 的回退 |
| 传输 | 渲染层只传模型 id 与请求体，URL/密钥/诗酱 `code` 注入都在 Rust |
| 设置浮层 | 右侧内容之上、左侧导航之下；`Teleport` 到 `.settings-root`，点空白关闭 |

## 数据模型

### 设置

`src/services/settings.ts` 的 `llm` 组改成：

```ts
interface Settings {
  llm: {
    models: LlmModelConfig[]
    activeId: string | null
    allowPlugins: boolean
  }
}
```

模型配置是判别联合：

```ts
interface OpenAiModelConfig {
  id: string
  name: string
  type: 'openai'
  baseUrl: string
  model: string
  temperature: number
  maxTokens: number
}

interface ShijiangModelConfig {
  id: string
  name: string
  type: 'shijiang'
  baseUrl: string
}

type LlmModelConfig = OpenAiModelConfig | ShijiangModelConfig
```

默认值只在 `src/services/llm/models.ts` 与 `DEFAULT_SETTINGS` 维护：

- OpenAI 地址 `https://api.openai.com/v1`，模型名 `gpt-4o-mini`，温度 `0.7`，最大回复 `1024`。
- 诗酱地址 `http://127.0.0.1:7863`。
- 首次安装给一条 id 为 `default`、名为 `OpenAI` 的模型，`activeId = 'default'`。

归一化规则：

- `models` 缺失时，从旧的顶层 `llm.baseUrl/model/temperature/maxTokens` 迁出一条 id 为 `default` 的 OpenAI 模型；没有旧字段就用默认值。
- `models` 显式为 `[]` 时保持空数组，表示用户删光了；不自动补回默认模型。
- 非数组、坏项、重复 id 丢弃；缺名字补 `未命名模型`；类型非法按 OpenAI 处理。
- OpenAI 的数值字段缺失或越界回落/夹取；地址为空回落默认地址。
- `activeId` 不在 `models` 里时落到第一条；没有模型时为 `null`。
- 迁移后删除顶层的 `baseUrl/model/temperature/maxTokens`，避免两套字段并存。

### 密钥

- 新文件 `<appData>/llm-keys.json`，内容为 `{ "<模型 id>": "<Key 或访问码>" }`，Unix 下 `0600`。
- 读取某个模型时先查 map；查不到且模型 id 是 `default`，再读旧 `<appData>/llm-key.json` 的 `apiKey`。
- 给 `default` 写新 Key 或清除时，同时删掉旧文件，避免旧值阴魂不散。
- 清除一个模型不影响其他模型。

### 迁移

旧设置 + 旧 Key 的升级路径必须在用户还没打开设置页时也能工作：

- TS 的 `mergeSettings` 在内存里迁移成一条 `default` 模型。
- Rust 的 `read_model_config` 在 `llm.models` 缺失时，对 `model_id == "default"` 回退到旧的 `llm.baseUrl`。
- Rust 的 `read_api_key("default")` 回退到 `llm-key.json`。

这样旧用户直接打开聊天也能继续用，直到下一次保存设置才落成新结构。

## 插件接口

`src/lib/plugin-api.ts` 新增：

```ts
type LlmThinking = 'off' | 'low' | 'medium' | 'high'
type LlmModelType = 'openai' | 'shijiang'

interface LlmModelInfo {
  id: string
  name: string
  type: LlmModelType
  active: boolean
  capabilities: {
    streaming: boolean
    thinking: LlmThinking[]
    context: boolean
    images: boolean
  }
}

interface LlmRequest {
  messages: LlmMessage[]
  modelId?: string
  thinking?: LlmThinking
  contextMessages?: number
  model?: string
  temperature?: number
  maxTokens?: number
}

interface LlmService {
  listModels(): Promise<LlmModelInfo[]>
  chat(req: LlmRequest): AsyncIterable<string>
  complete(req: LlmRequest): Promise<string>
}
```

语义：

- `listModels()` 只返回 id、名字、类型、是否使用中、能力；**不返回地址、Key、访问码**。
- 不传 `modelId` 用设置里的 `activeId`；传了不存在的 id 抛 `config`。
- `thinking` 只对 OpenAI 类型生效；`off` 不发送，`low/medium/high` 映射到 `reasoning_effort`。
- `contextMessages` 只对 OpenAI 类型生效；诗酱只取最后一条用户消息，能力里 `context: false`。
- `model` 仍保留，含义是「OpenAI 类型下覆盖该条配置里的模型名」；诗酱忽略。
- `temperature` / `maxTokens` 对诗酱忽略，不报错。
- 总开关关闭时 `listModels()` 与 `chat()` 都抛 `config`；设置页的「测试连接」不走这个闸门。

## 两种模型的实际行为

| 行为 | OpenAI 类型 | 诗酱类型 |
| --- | --- | --- |
| 请求 | `POST {base}/chat/completions`，SSE | `POST {base}/chat` 或 `/chat_image`，整包 JSON |
| 流式 | 逐 token | 整段文本一次 `yield`，然后结束 |
| 消息 | `messages` 全带（按上下文裁剪） | 只取最后一条 `user` |
| 图片 | 最新消息里的多张图 | 只取最新消息的第一张，走 `/chat_image` |
| 温度/最大回复 | 生效 | 忽略 |
| 思考等级 | `reasoning_effort` | 忽略 |
| 上下文 | 按 `contextMessages` 裁剪 | 忽略，能力里标 `context: false` |
| 媒体 | 不涉及 | `media` 丢弃；`reply` 为空时视为空回答 |
| 中断 | `break` 中止请求 | 只能取消请求；已返回的整段无法撤回 |
| 错误 | `config/auth/rate-limit/network/server` | 同左；401→auth，429→rate-limit，坏 JSON→server |

### 上下文裁剪

`contextMessages = N` 表示：保留最近 N 条非 system 历史，加上最后一条消息；system 消息始终保留。

- `N = 0`：system + 最后一条。
- 裁剪后如果第一条非 system 是 assistant，连续丢掉，直到 user 或空。
- 不传或非有限数字：不裁剪。
- 越界夹到 `0–100`；设置界面只提供 `0/5/10/20/40`。
- 聊天插件的历史上限仍是 40，所以 40 = 全部。

### 诗酱适配

- 最后一条 user 的 `content` 是字符串：取该字符串。
- 是分片数组：拼接所有 `text` 分片；取第一个 `image_url`，且 URL 必须以 `data:image/` 开头，否则忽略图片。
- 有图 → `/chat_image`，body `{ message, image }`；无图 → `/chat`，body `{ message }`。
- 没有 user、文字为空且没有可用图片 → `config`。
- Rust 在发送前注入 `user: "owner"`、`code`、`music: ""`，并覆盖渲染层可能带上的同名字段。
- `readShijiangReply` 解析 `{ reply }`；`reply` 不是字符串或 JSON 坏了 → `server`；缺失或空串 → `null`（不产生文本块），媒体字段忽略。

### 思考等级

- `off` 不写入请求体，避免给不支持 `reasoning_effort` 的模型添麻烦。
- `low/medium/high` 写入 `reasoning_effort`。
- 目前不做供应商字段映射（`enable_thinking`、`thinking_budget` 等）；如果用户常用服务不是 `reasoning_effort`，后续再加映射层。
- 诗酱只提供 `off`；OpenAI 类型统一提供四档，服务端不支持某一档时按 `server` 错误返回。插件传 `off` 一定不发送。

## 传输与安全

渲染层仍然不能指定 URL。`LlmCall` 改成：

```ts
interface LlmCall {
  id: string
  modelId: string
  endpoint: 'chat_completions' | 'chat' | 'chat_image'
  body: Record<string, unknown>
}
```

Rust：

- 按 `modelId` 在设置里找模型，找不到 → `no-config`。
- 按模型类型校验 `endpoint`，不匹配 → `invalid-url`。
- OpenAI：拼 `/chat/completions`，`Authorization: Bearer <key>`，SSE 解析不变。
- 诗酱：拼 `/chat` 或 `/chat_image`，注入 `user/code/music`，整包读回后作为一个 `delta` 事件发回，再发 `end`。
- `allowPlugins` 在 Rust 再判一次，缺失按关闭。
- `llm_probe(modelId)` 用于设置页测试：OpenAI 发一个 16 token 的非流式请求并检查 JSON；诗酱打 `/auth` 检查访问码。这个命令是用户主动触发的配置验证，不检查 `allowPlugins`。

## 设置界面

### 模型列表

`LlmPane` 改成：

- 「模型」区：按 `models` 顺序展示行。
  - 行内容：名字、类型标签（OpenAI 兼容 / 诗酱）、使用中标记、未设置密钥提示。
  - 点击行设为使用中；行内有「编辑」「删除」。
  - 删除二次确认；删除使用中的模型后落到剩下的第一条，删光则 `activeId = null`。
  - 最后一项固定为「＋ 添加模型」。
- 「插件」区：保留「允许插件调用模型」。
- 「连接」区：测试当前使用中的模型；没有模型或没密钥时禁用。

### 编辑浮层

添加和编辑复用 `LlmModelEditor.vue`：

- 顶部标题「添加模型」/「编辑模型」。
- 横向单选：OpenAI 兼容 / 诗酱，用 `DpRadio`。
- 切换类型时保留 id 与名字，重置该类型的专属字段。
- OpenAI 表单：名称、接口地址、模型名、温度、最大回复、API Key。
- 诗酱表单：名称、服务地址、访问码。
- 密钥输入留空表示「保持原值」；「清除」在保存时生效；状态显示已保存/未设置。
- 底部保存/取消；保存失败留在浮层并显示原因。

### 层级与交互

- `SettingsPage.vue` 的 `.settings-root` 加 `position: relative`，`.settings-nav` 加 `position: relative; z-index: 3`。
- 浮层用 `<Teleport to=".settings-root">`，`position: absolute; inset: 0; z-index: 2`。
- 因此浮层盖住右侧内容，左侧导航在它之上仍可点；切换页签会让 `LlmPane` 卸载，浮层随之消失。
- 点浮层空白（背景）关闭；点卡片内部不关闭。
- 不用 `position: fixed`：`.settings-pane` 是滚动容器，fixed 浮层容易越出窗口圆角或盖住标题栏。

## 聊天插件

### 会话字段

每条会话索引增加：

```js
{
  modelId?: string,
  thinking: 'off' | 'low' | 'medium' | 'high',
  contextMessages: number
}
```

- 旧会话缺字段时：`thinking = 'off'`，`contextMessages = 40`，`modelId` 用当前使用中的模型。
- 新会话用当前使用中的模型，思考 `off`，上下文 `40`。
- 模型被删或不在列表里时，回落到当前使用中的模型；思考等级不支持时回落到 `off`。
- 模型/思考/上下文按会话保存，不改 `updatedAt`，不把会话顶到最前。

### 控件

`ComposeBox` 上方加一条 `.chat-llm-bar`：

- 模型下拉：来自 `services.llm.listModels()`；空列表显示「未配置模型」，发送后由宿主报 `config`。
- 思考下拉：关/低/中/高；诗酱或不支持思考的模型禁用。
- 上下文下拉：不带历史 / 最近 5 条 / 10 条 / 20 条 / 全部；诗酱禁用。
- 模型列表读取失败时显示错误文案，不阻塞聊天历史。

### 发送

```js
ctx.services.llm.chat({
  messages,
  modelId: currentModelId,
  thinking: thinking === 'off' ? undefined : thinking,
  contextMessages,
})
```

- 宿主再做一次上下文裁剪，插件不用自己裁。
- 诗酱只取最后一条 user；助手的 system 提示词和历史不会发出去。
- 空回答时给一条 hint，避免用户只看到自己的消息。

## 方案取舍

- **插件契约：文本流 + 参数（选中）** vs 事件流（能带媒体，但破坏所有插件）vs 单独 `services.shijiang`（插件必须感知类型）。选文本流，媒体留到以后单独通道。
- **诗酱上下文：只发最后一条（选中）** vs 拼历史（能带上下文，但不是原生对话，容易超长）vs 不进聊天插件。选 A。
- **上下文控制：历史条数（选中）** vs 是否带历史 vs 只读模型窗口。选 A。
- **模型选择：按会话（选中）** vs 按助理 vs 全局唯一。按会话最灵活，助理继续只负责人格。
- **密钥：每模型文件（选中）** vs 系统钥匙串 vs 全塞设置。文件方案改动小，沿用现有 `0600` 约束。

## 验证

- `pnpm test`：设置迁移、模型归一化、上下文裁剪、诗酱适配、服务路由、聊天插件存储与发送。
- `cargo test --manifest-path src-tauri/Cargo.toml`：每模型密钥、旧 Key 回退、两类请求构造、诗酱整包响应、`llm_probe`。
- `npx vue-tsc --noEmit`：Vue 浮层与聊天插件类型。
- `npx vite build --config plugins-src/chat/vite.config.js`，再复制 `dist/index.js` 与 `dist/manifest.json` 到 `plugins/com.desktoppet.chat/`。
- 手工：浮层层级、点空白关闭、导航仍可点；添加/编辑/删除/切换类型；模型测试；聊天里切换模型/思考/上下文；诗酱只发最后一条、图片走 `/chat_image`。

## 遗留

- 诗酱的 `media` 不显示；只返回媒体时聊天里是空回答。
- 思考等级只映射 `reasoning_effort`，不做供应商自定义字段。
- 模型列表在聊天窗口打开时读取一次；设置里新增模型后要重开聊天窗口才看到。
