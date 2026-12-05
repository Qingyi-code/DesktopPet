# LLM 服务设计

## 背景与目标

插件需要一个调用大模型的能力，第一个消费者是聊天插件：对话流式输出，走 OpenAI 兼容接口（`/v1/chat/completions`）。

三条硬约束决定了形状：

- **插件拿不到 API Key。** 插件能调服务，但服务对象上没有任何读取配置的入口；Key 不进入面板窗口（插件所在的 webview）。
- **流式是主路径。** 逐字吐出来，不是等全文再渲染。
- **可中断。** 卡片销毁或插件 `break` 之后，请求要停，不能继续计费。

## 非目标

- 不做 embedding、工具调用、多厂商独立适配器（只做 OpenAI 兼容一种，接口为以后留位）。
- 不存会话：历史由插件自己拼 `messages`，宿主无状态。
- 不做按插件逐个授权（只留一个总开关）。
- 不实现聊天插件本身。

## 约束

- 默认值只在 `DEFAULT_SETTINGS` 维护一份，Rust 不知道默认值。
- 网络请求放 Rust（`reqwest`）：前端 `fetch` 会被 CORS 挡住（本地 Ollama 默认不放行），且 Key 只能留在渲染进程。
- 请求地址由 Rust 生成：渲染进程只能给请求体，不能指定 URL——否则它能把用户的 Key 发给任意主机。
- OpenAI 的请求体与 SSE 语义归 TS 适配器；Rust 只认「发出去」和「`data:` 载荷回来」，不认识 `choices`。
- 设置 UI 只用 `DpSection` / `DpRow` 与 `dp-*` 类，字号用 `--dp-font-*` token。

## 方案

- **A. 前端 `fetch`**：零依赖，但受 CORS 限制、Key 必须在前端，插件与宿主同上下文，隔离不了。
- **B. Rust `reqwest` + IPC 通道推流**（选中）：无 CORS，Key 只在 Rust 进程，插件销毁可中止。
- **C. Rust 只转发字节、前端解析 SSE**：UTF-8 被网络分片切断时要处理字节重组，等于把最脏的活放在最难测的一侧，且无法按行切分。

选 B，并把 SSE 分帧留在 Rust（按 `\n\n` 切字节、整块解码，天然避免半个汉字），协议解析留在 TS（可单测、换厂商只动一处）。

## 设计

### 契约（`src/lib/plugin-api.ts`）

```ts
export type LlmRole = 'system' | 'user' | 'assistant'
export interface LlmMessage { role: LlmRole; content: string }
export interface LlmRequest {
  messages: LlmMessage[]
  model?: string
  temperature?: number
  maxTokens?: number
}
export type LlmErrorCode = 'config' | 'auth' | 'rate-limit' | 'network' | 'aborted' | 'server'
export interface LlmError extends Error { code: LlmErrorCode; status?: number }
export interface LlmService {
  chat(req: LlmRequest): AsyncIterable<string>
  complete(req: LlmRequest): Promise<string>
}
```

`PluginServices` 增加 `llm: LlmService`，插件级与卡片级都能用。用 `break` 退出 `for await` 即中断。

### 传输（Rust）

- `llm_request(call: { id, body }, on_event: Channel<LlmEvent>)`：**地址、Key、开关全部由 Rust 从设置文件读**。渲染进程能直接 `invoke` 已注册的命令，如果允许它传 URL，就等于允许它把用户的 Key 当 `Authorization` 头发到任意服务器（顺带能打内网）。命令立刻返回，结果全部走通道。
  - `LlmEvent`: `{ type: 'delta', data }` / `{ type: 'end' }` / `{ type: 'error', kind, status?, message }`
  - `kind` ∈ `no-config` | `disabled` | `no-key` | `invalid-url` | `http` | `network` | `server`
  - `allowPlugins` 在这里再判一次（缺失按关闭）：只在前端判等于没判，插件绕过 TS 适配器就能发请求。
  - 200 但整条流没有一个 `data:`（配错地址、代理拦截页）发 `server` 错误，不能当"空回答"；结尾没有空行收尾的残包先 flush 再判。
- `llm_abort(id)`：从状态表里取 `AbortHandle` 并 `abort()`；同一个 `id` 再次发起时旧请求先被中止，任务收尾只删自己那一条（按归属令牌比对）。
- 只用连接超时（15s），不设总超时（流式会被误杀）。
- 非 200：读正文前 500 字符随 `http` 错误带回。

### 密钥

单独文件 `<appData>/llm-key.json`，内容 `{ "apiKey": "…" }`，Unix 下 `0600`。它不进 `settings.json`，因此 `load_settings` 的返回值天然不含密钥，面板窗口与插件都读不到。

- `llm_set_key(key)` / `llm_key_status() -> bool` / `llm_clear_key()`

### 协议适配（TS，`src/services/llm/`）

- `openai.ts`：`toOpenAiBody(req, config)`、`readDelta(data)`（流里出现 `{"error":…}` 必须抛错，不能当空内容）、`mapFailure(kind, status, message)`。
- `transport.ts`：把 `invoke` + `Channel` 包成 `AsyncIterable<string>`；`return()` 时调 `llm_abort`。
- `index.ts`：`createLlmService()`，读配置、查开关、串起两边；`complete()` 就是消费 `chat()` 后拼接。

### 设置

`Settings` 加 `llm` 组：`baseUrl`（默认 `https://api.openai.com/v1`）、`model`（`gpt-4o-mini`）、`temperature`（0.7，范围 0–2）、`maxTokens`（1024，范围 1–32000）、`allowPlugins`（true）。

设置窗新增「模型」页签（排在「功能面板」与「插件」之间）：服务（地址、Key、状态、清除）、模型（模型名、温度、最大回复）、插件（总开关）、连接（测试连接）。

## 遗留

- 测试连接只验证「能拿到一个 token」，不验证模型名是否有效。
- Key 明文落盘（文件权限 0600），不引系统钥匙串。
