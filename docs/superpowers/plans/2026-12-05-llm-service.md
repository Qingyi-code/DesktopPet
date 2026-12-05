# LLM 服务实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 给插件一个可流式调用 OpenAI 兼容接口的 `services.llm`，API Key 只存在于 Rust 进程。

**Architecture:** Rust 用 `reqwest` 发请求、按 SSE 空行切块、通过 Tauri `Channel` 把 `data:` 载荷推回前端；TS 适配器负责拼 OpenAI 请求体、解析增量和错误码；`PluginServices.llm` 暴露 `chat()` / `complete()`。Key 存在独立的 `llm-key.json`，不进 `settings.json`。

**Tech Stack:** TypeScript + Vue 3 + Vitest；Rust + Tauri 2.13 + `reqwest`（rustls）+ `futures-util`。

**Spec:** `docs/superpowers/specs/2026-12-05-llm-service-design.md`

## Global Constraints

- 默认值只在 `DEFAULT_SETTINGS` 维护；Rust 不写默认值。
- `llm.baseUrl` 默认 `https://api.openai.com/v1`，`model` 默认 `gpt-4o-mini`，`temperature` 默认 `0.7`（范围 0–2），`maxTokens` 默认 `1024`（范围 1–32000），`allowPlugins` 默认 `true`。
- 命令名固定：`llm_request` / `llm_abort` / `llm_set_key` / `llm_key_status` / `llm_clear_key`。
- Key 文件为 `<appData>/llm-key.json`，Unix 下权限 `0600`；不写入 `settings.json`。
- 新 UI 只用 `DpSection` / `DpRow` 与 `dp-*` 类，字号用 `--dp-font-*` token，不写死 `font-size`。
- 改完 `docs/` 必须让 `src/services/plugin-docs.test.ts` 通过：文档里出现的 `services.x`、`ctx.x` 必须在接口里存在，引用的仓库路径必须真实存在。

## Review Focus

- `baseUrl` 末尾带 `/` 或已经带 `/chat/completions` → URL 拼成 `//chat/completions`（Task 5 的 `chatUrl` 测试）。
- 中文/emoji 跨网络分片被切断 → 输出乱码（Task 4 的 `take_events` 分片测试）。
- 断网或中途出错时迭代器静默结束，插件以为回答完了（Task 6 的错误事件测试）。
- 插件 `break` 后请求仍在跑、继续计费（Task 6 的 `llm_abort` 断言）。
- 没配 Key 或关掉总开关时插件挂起、或拿到无法分支的错误（Task 5 的 `mapFailure` 与 Task 7 的开关测试）。

---

### Task 1: 设置增加 `llm` 组

**Files:**
- Modify: `src/services/settings.ts:7-41`（`Settings` / `SettingsPatch`）、`:47-73`（`DEFAULT_SETTINGS`）、`:96-120`（`mergeSettings`）
- Modify: `src/windows/settings/useSettings.ts:10-25`（`applyPatch`）
- Test: `src/services/settings.test.ts`、`src/windows/settings/useSettings.test.ts`

**Interfaces:**
- Produces: `Settings['llm'] = { baseUrl: string; model: string; temperature: number; maxTokens: number; allowPlugins: boolean }`；`SettingsPatch['llm']?: Partial<Settings['llm']>`。

- [ ] **Step 1: 写失败测试（合并默认值与夹取）**

在 `src/services/settings.test.ts` 的 `describe('mergeSettings')` 内追加：

```ts
  it('llm 组缺字段时补默认值', () => {
    const s = mergeSettings({ llm: { model: 'gpt-4o' } })
    expect(s.llm.model).toBe('gpt-4o')
    expect(s.llm.baseUrl).toBe('https://api.openai.com/v1')
    expect(s.llm.temperature).toBe(0.7)
    expect(s.llm.allowPlugins).toBe(true)
  })

  it('llm 数值越界被夹回范围', () => {
    const s = mergeSettings({ llm: { temperature: 9, maxTokens: 0 } })
    expect(s.llm.temperature).toBe(2)
    expect(s.llm.maxTokens).toBe(1)
  })

  it('llm 字段类型不对时回落默认值', () => {
    const s = mergeSettings({ llm: { baseUrl: 42, model: '', temperature: 'hot' } })
    expect(s.llm.baseUrl).toBe('https://api.openai.com/v1')
    expect(s.llm.model).toBe('gpt-4o-mini')
    expect(s.llm.temperature).toBe(0.7)
  })
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/services/settings.test.ts`
Expected: FAIL，`s.llm` 为 `undefined`（读取 `model` 抛 TypeError）。

- [ ] **Step 3: 实现类型、默认值与归一化**

`Settings` 增加：

```ts
  llm: {
    baseUrl: string
    model: string
    temperature: number
    maxTokens: number
    allowPlugins: boolean
  }
```

`DEFAULT_SETTINGS` 增加 `llm: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', temperature: 0.7, maxTokens: 1024, allowPlugins: true }`；`SettingsPatch` 增加 `llm?: Partial<Settings['llm']>`。

`mergeSettings` 里照 `panel` 的先例加一段：`llm` 非对象则整组回落默认值；`baseUrl` / `model` 非字符串或 trim 后为空则用默认值；`temperature` / `maxTokens` 用新的局部函数 `clampNumber(value: unknown, min: number, max: number, fallback: number): number`（非有限数字返回 fallback，否则 `Math.min(max, Math.max(min, value))`）；`allowPlugins` 非布尔则 `true`。

- [ ] **Step 4: 跑该测试确认通过**

Run: `pnpm test src/services/settings.test.ts`
Expected: PASS。

- [ ] **Step 5: 写失败测试（`applyPatch` 不丢组）**

在 `src/windows/settings/useSettings.test.ts` 的 `describe('applyPatch')` 内追加：

```ts
  it('改别的分组不会丢掉 llm 组', () => {
    const next = applyPatch(DEFAULT_SETTINGS, { general: { colorMode: 'dark' } })
    expect(next.llm.model).toBe(DEFAULT_SETTINGS.llm.model)
  })

  it('llm 分组可以单独改，其余字段保持', () => {
    const next = applyPatch(DEFAULT_SETTINGS, { llm: { model: 'gpt-4o' } })
    expect(next.llm.model).toBe('gpt-4o')
    expect(next.llm.baseUrl).toBe(DEFAULT_SETTINGS.llm.baseUrl)
  })
```

- [ ] **Step 6: 跑测试确认失败**

Run: `pnpm test src/windows/settings/useSettings.test.ts`
Expected: FAIL，`next.llm` 为 `undefined`。

- [ ] **Step 7: 在 `applyPatch` 的返回对象里加一组**

在 `plugins` 之后加 `llm: { ...current.llm, ...patch.llm },`。

- [ ] **Step 8: 跑全量测试并提交**

Run: `pnpm test`
Expected: PASS（含既有 42 个文件）。

```bash
git add src/services/settings.ts src/services/settings.test.ts src/windows/settings/useSettings.ts src/windows/settings/useSettings.test.ts
git commit -m "feat(settings): 增加 llm 配置分组"
```

---

### Task 2: 定义插件侧契约类型

**Files:**
- Modify: `src/lib/plugin-api.ts:1-6`（文件头注释）、`:120-129`（`PluginServices` 之前插入类型）

**Interfaces:**
- Produces: `LlmRole`、`LlmMessage`、`LlmRequest`、`LlmErrorCode`、`LlmError`、`LlmService`（本任务只导出类型，`PluginServices.llm` 在 Task 7 落地，避免中途类型检查变红）。

- [ ] **Step 1: 写类型**

在 `Notifier` 定义之后、`PluginServices` 之前插入：

```ts
export type LlmRole = 'system' | 'user' | 'assistant'

export interface LlmMessage {
  role: LlmRole
  content: string
}

export interface LlmRequest {
  messages: LlmMessage[]
  /** 缺省用设置里的模型 */
  model?: string
  temperature?: number
  maxTokens?: number
}

export type LlmErrorCode = 'config' | 'auth' | 'rate-limit' | 'network' | 'aborted' | 'server'

/** 抛出的对象是 Error，额外带 `code`；插件按 `code` 分支，不要 `instanceof` */
export interface LlmError extends Error {
  code: LlmErrorCode
  status?: number
}

export interface LlmService {
  /** 流式：逐段吐文本；`break` 即中断并让 Rust 放弃连接 */
  chat(req: LlmRequest): AsyncIterable<string>
  /** 非流式：一次拿全文 */
  complete(req: LlmRequest): Promise<string>
}
```

- [ ] **Step 2: 更新文件头注释**

把 `services` 那段里的「没有 audio、llm——不加占位字段」改成只提 audio，即「没有 audio——不加占位字段」。

- [ ] **Step 3: 类型检查**

Run: `pnpm build`
Expected: PASS（`vue-tsc --noEmit` 通过，`vite build` 结束无报错）。

- [ ] **Step 4: 提交**

```bash
git add src/lib/plugin-api.ts
git commit -m "feat(plugin-api): 定义 llm 服务契约"
```

---

### Task 3: Rust 侧密钥文件与三个命令

**Files:**
- Create: `src-tauri/src/llm_key.rs`
- Modify: `src-tauri/src/lib.rs:1-14`（`mod` 声明）、`:24-55`（命令注册）

**Interfaces:**
- Produces: `llm_key::read_api_key(root: &Path) -> Option<String>`、`llm_key::key_path(root: &Path) -> PathBuf`；命令 `llm_set_key(app, key) -> Result<(), String>`、`llm_key_status(app) -> Result<bool, String>`、`llm_clear_key(app) -> Result<(), String>`。

- [ ] **Step 1: 写失败测试**

`src-tauri/src/llm_key.rs` 先只写测试与辅助函数：

```rust
#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("dp-llm-key-{}-{tag}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn key_round_trips_and_is_owner_only() {
        let dir = temp_dir("roundtrip");
        write_api_key(&dir, "sk-test").unwrap();
        assert_eq!(read_api_key(&dir).as_deref(), Some("sk-test"));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(key_path(&dir)).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o600);
        }
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn missing_file_reads_as_none() {
        let dir = temp_dir("missing");
        assert_eq!(read_api_key(&dir), None);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn clearing_removes_the_file() {
        let dir = temp_dir("clear");
        write_api_key(&dir, "sk-test").unwrap();
        clear_api_key(&dir).unwrap();
        assert!(!key_path(&dir).exists());
        assert_eq!(read_api_key(&dir), None);
        let _ = fs::remove_dir_all(&dir);
    }
}
```

- [ ] **Step 2: 跑测试确认失败**

Run: `cargo test --manifest-path src-tauri/Cargo.toml llm_key`
Expected: FAIL，`write_api_key` / `read_api_key` / `key_path` / `clear_api_key` 未定义。

- [ ] **Step 3: 实现**

`key_path(root) = root.join("llm-key.json")`；`read_api_key` 读文件、解析 `{ "apiKey": string }`，文件缺失或 JSON 坏返回 `None`；`write_api_key` 写 `json!({ "apiKey": key })`，走 tmp + rename，然后在 `#[cfg(unix)]` 下 `fs::set_permissions(..., Permissions::from_mode(0o600))`；`clear_api_key` 文件不存在也算成功。三个命令都从 `app.path().app_data_dir()` 取 root，`llm_set_key` 对 trim 后为空的 key 返回 `Err("API Key 不能为空".into())`。

- [ ] **Step 4: 注册模块与命令**

`lib.rs` 增加 `mod llm_key;`，`generate_handler!` 里加三行（按组插在 `settings::` 之后）。

- [ ] **Step 5: 跑测试确认通过**

Run: `cargo test --manifest-path src-tauri/Cargo.toml llm_key`
Expected: PASS（`key_round_trips_and_is_owner_only` 在 macOS 上验证 0600）。

- [ ] **Step 6: 提交**

```bash
git add src-tauri/src/llm_key.rs src-tauri/src/lib.rs
git commit -m "feat(llm): 独立保存 API Key 并开放读写命令"
```

---

### Task 4: Rust 侧流式传输

**Files:**
- Create: `src-tauri/src/llm.rs`
- Modify: `src-tauri/Cargo.toml:24-30`（`[dependencies]`）
- Modify: `src-tauri/src/lib.rs:1-14`、`:24-55`、`:56-75`（`setup` 里 `manage` 状态）

**Interfaces:**
- Consumes: `llm_key::read_api_key`。
- Produces: 命令 `llm_request(app, state, call: LlmCall, on_event: Channel<LlmEvent>) -> Result<(), String>`、`llm_abort(state, id: String) -> Result<(), String>`；`LlmEvent` 序列化为 `{ "type": "delta", "data" }` / `{ "type": "end" }` / `{ "type": "error", "kind", "status", "message" }`，`kind` ∈ `no-key` | `invalid-url` | `http` | `network`。

- [ ] **Step 1: 加依赖**

`Cargo.toml` 增加：

```toml
futures-util = { version = "0.3", default-features = false, features = ["std"] }
reqwest = { version = "0.12", default-features = false, features = ["json", "stream", "rustls-tls"] }
```

- [ ] **Step 2: 写失败测试（分帧）**

`src-tauri/src/llm.rs` 先写 `take_events` / `data_payloads` 的测试：

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn take_events_handles_lf_and_crlf() {
        let mut buf = b"data: a\n\ndata: b\r\n\r\n".to_vec();
        assert_eq!(take_events(&mut buf), vec!["data: a".to_string(), "data: b".to_string()]);
        assert!(buf.is_empty());
    }

    #[test]
    fn partial_event_stays_in_buffer() {
        let mut buf = b"data: a\n\ndata: par".to_vec();
        assert_eq!(take_events(&mut buf), vec!["data: a".to_string()]);
        assert_eq!(buf, b"data: par".to_vec());
    }

    #[test]
    fn multibyte_char_split_across_chunks_is_not_corrupted() {
        let bytes = "data: 中文\n\n".as_bytes();
        let mut buf = Vec::new();
        buf.extend_from_slice(&bytes[..8]);
        assert!(take_events(&mut buf).is_empty());
        buf.extend_from_slice(&bytes[8..]);
        assert_eq!(take_events(&mut buf), vec!["data: 中文".to_string()]);
    }

    #[test]
    fn data_payloads_skips_comments_and_strips_space() {
        let block = ": keep-alive\ndata: {\"a\":1}\ndata:[DONE]\n";
        assert_eq!(data_payloads(block), vec!["{\"a\":1}".to_string(), "[DONE]".to_string()]);
    }
}
```

- [ ] **Step 3: 跑测试确认失败**

Run: `cargo test --manifest-path src-tauri/Cargo.toml llm::`
Expected: FAIL，函数未定义。

- [ ] **Step 4: 实现分帧与命令**

`take_events(&mut Vec<u8>) -> Vec<String>`：在字节层面找分隔符 `\n\n`（2 字节）或 `\n\r\n`（3 字节），把分隔符之前的字节 `String::from_utf8_lossy` 成块、`drain` 掉，循环到找不到为止；不完整的尾块留在缓冲里。`data_payloads(block: &str) -> Vec<String>`：按 `\n` 切行、去掉行尾 `\r`，只保留 `data:` 开头的行，剥掉前缀与至多一个空格，空载荷丢弃。

`LlmState(Mutex<HashMap<String, tauri::async_runtime::JoinHandle<()>>>)`；`llm_request` 校验 `url` 以 `http://` 或 `https://` 开头（否则发 `invalid-url`），读 Key（缺失发 `no-key`），`tauri::async_runtime::spawn` 一个任务并把 `JoinHandle` 存表，命令本身返回 `Ok(())`。任务内：`reqwest::Client::builder().connect_timeout(Duration::from_secs(15))` 建客户端，POST 带 `Authorization: Bearer <key>`、`Accept: text/event-stream`；非 200 时读正文前 500 字符发 `http` 错误；成功后遍历 `bytes_stream()`，每块 `extend` 进缓冲、`take_events` 后逐条 `on_event.send(LlmEvent::Delta { data })`，发送失败即返回；流正常结束发 `End`，网络错误发 `network`；任务收尾从状态表里移除自己的 id。`llm_abort` 取走并 `abort()` 对应 `JoinHandle`（找不到视为成功）。

- [ ] **Step 5: 注册模块、状态与命令**

`lib.rs` 加 `mod llm;`；`.manage(llm::LlmState::default())` 放在 `.setup` 里 `app.manage(...)`；`generate_handler!` 加 `llm::llm_request`、`llm::llm_abort`。

- [ ] **Step 6: 跑测试与检查**

Run: `cargo test --manifest-path src-tauri/Cargo.toml llm::` ，再 `cargo check --manifest-path src-tauri/Cargo.toml`
Expected: 测试 PASS，`cargo check` 无 warning 之外的报错。

- [ ] **Step 7: 提交**

```bash
git add src-tauri/src/llm.rs src-tauri/src/lib.rs src-tauri/Cargo.toml src-tauri/Cargo.lock
git commit -m "feat(llm): 流式请求转发与中止命令"
```

---

### Task 5: OpenAI 协议适配

**Files:**
- Create: `src/services/llm/openai.ts`、`src/services/llm/errors.ts`
- Test: `src/services/llm/openai.test.ts`、`src/services/llm/errors.test.ts`

**Interfaces:**
- Consumes: `LlmRequest`、`LlmError`、`LlmErrorCode`（Task 2）。
- Produces: `LlmConfig`（`{ baseUrl, model, temperature, maxTokens, allowPlugins }`）、`chatUrl(baseUrl: string): string`、`toOpenAiBody(req: LlmRequest, config: LlmConfig): Record<string, unknown>`、`readDelta(data: string): string | null`、`mapFailure(kind: string, status: number | null, message: string): LlmError`、`llmError(code, message, status?): LlmError`。

- [ ] **Step 1: 写失败测试**

`src/services/llm/openai.test.ts`：

```ts
import { describe, it, expect } from 'vitest'
import { chatUrl, readDelta, toOpenAiBody, mapFailure } from './openai'
import type { LlmConfig } from './openai'

const config: LlmConfig = {
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  temperature: 0.7,
  maxTokens: 1024,
  allowPlugins: true,
}

describe('chatUrl', () => {
  it('拼在 baseUrl 后面，容忍尾部斜杠', () => {
    expect(chatUrl('https://api.openai.com/v1')).toBe('https://api.openai.com/v1/chat/completions')
    expect(chatUrl('https://api.openai.com/v1/')).toBe('https://api.openai.com/v1/chat/completions')
    expect(chatUrl('http://localhost:11434/v1///')).toBe('http://localhost:11434/v1/chat/completions')
  })

  it('已经写全时不重复拼接', () => {
    expect(chatUrl('https://api.openai.com/v1/chat/completions')).toBe(
      'https://api.openai.com/v1/chat/completions'
    )
  })
})

describe('toOpenAiBody', () => {
  it('缺省值来自配置，且总是流式', () => {
    const body = toOpenAiBody({ messages: [{ role: 'user', content: 'hi' }] }, config)
    expect(body).toEqual({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'hi' }],
      stream: true,
      temperature: 0.7,
      max_tokens: 1024,
    })
  })

  it('请求里的参数覆盖配置', () => {
    const body = toOpenAiBody(
      { messages: [{ role: 'user', content: 'hi' }], model: 'gpt-4o', temperature: 0, maxTokens: 16 },
      config
    )
    expect(body.model).toBe('gpt-4o')
    expect(body.temperature).toBe(0)
    expect(body.max_tokens).toBe(16)
  })
})

describe('readDelta', () => {
  it('取出增量文本', () => {
    expect(readDelta('{"choices":[{"delta":{"content":"你"}}]}')).toBe('你')
  })

  it('没有内容时返回 null', () => {
    expect(readDelta('[DONE]')).toBeNull()
    expect(readDelta('{"choices":[{"delta":{"role":"assistant"}}]}')).toBeNull()
    expect(readDelta('{"choices":[]}')).toBeNull()
    expect(readDelta('not json')).toBeNull()
  })
})

describe('mapFailure', () => {
  it('按 kind 与状态码映射', () => {
    expect(mapFailure('no-key', null, 'x').code).toBe('config')
    expect(mapFailure('invalid-url', null, 'x').code).toBe('config')
    expect(mapFailure('network', null, 'x').code).toBe('network')
    expect(mapFailure('http', 401, 'x').code).toBe('auth')
    expect(mapFailure('http', 403, 'x').code).toBe('auth')
    expect(mapFailure('http', 429, 'x').code).toBe('rate-limit')
    expect(mapFailure('http', 500, 'x').code).toBe('server')
    expect(mapFailure('weird', 418, 'x').code).toBe('server')
  })

  it('保留状态码与原始信息', () => {
    const err = mapFailure('http', 429, 'slow down')
    expect(err.status).toBe(429)
    expect(err.message).toContain('slow down')
    expect(err).toBeInstanceOf(Error)
  })
})
```

`src/services/llm/errors.test.ts`：

```ts
import { describe, it, expect } from 'vitest'
import { llmError, toLlmError } from './errors'

describe('llmError', () => {
  it('是 Error，带 code 与 status', () => {
    const err = llmError('auth', '失败', 401)
    expect(err).toBeInstanceOf(Error)
    expect(err.code).toBe('auth')
    expect(err.status).toBe(401)
  })
})

describe('toLlmError', () => {
  it('已是 LlmError 时原样返回', () => {
    const err = llmError('config', 'x')
    expect(toLlmError(err)).toBe(err)
  })

  it('普通错误包成 server', () => {
    const wrapped = toLlmError(new Error('boom'))
    expect(wrapped.code).toBe('server')
    expect(wrapped.message).toBe('boom')
  })

  it('非错误值也能包', () => {
    expect(toLlmError('oops').message).toBe('oops')
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/services/llm`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现**

`errors.ts`：`llmError` 用 `Object.assign(new Error(message), { code, status })`；`toLlmError` 用 `typeof err === 'object' && err !== null && 'code' in err` 判断。

`openai.ts`：`LlmConfig` 接口；`chatUrl` 先 `replace(/\/+$/, '')`，已以 `/chat/completions` 结尾则原样返回；`toOpenAiBody` 按 `req.x ?? config.x` 填 `model`、`temperature`、`max_tokens`，`stream: true`；`readDelta` 先判 `[DONE]`，再 `JSON.parse`（任何异常返回 `null`），取 `choices[0].delta.content`，非字符串返回 `null`；`mapFailure` 按测试表映射，`http` 的消息前缀 `HTTP ${status}`。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test src/services/llm`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/services/llm/openai.ts src/services/llm/openai.test.ts src/services/llm/errors.ts src/services/llm/errors.test.ts
git commit -m "feat(llm): OpenAI 请求体与增量解析"
```

---

### Task 6: TS 传输层

**Files:**
- Create: `src/services/llm/transport.ts`
- Test: `src/services/llm/transport.test.ts`

**Interfaces:**
- Consumes: `mapFailure`、`llmError`（Task 5）。
- Produces: `LlmCall`（`{ id: string; url: string; body: Record<string, unknown> }`）、`LlmTransport`（`{ stream(call: LlmCall): AsyncIterable<string> }`）、`createTransport(deps?: TransportDeps): LlmTransport`、`TransportDeps`（`invokeFn?`、`createChannel?`）。

- [ ] **Step 1: 写失败测试**

```ts
import { describe, it, expect } from 'vitest'
import { createTransport } from './transport'
import type { LlmCall } from './transport'

const call: LlmCall = { id: 'req-1', url: 'https://example.test/v1/chat/completions', body: {} }

interface FakeChannel<T> {
  onmessage: ((message: T) => void) | null
}

function harness(script: (emit: (m: unknown) => void) => void) {
  const calls: { command: string; args: Record<string, unknown> }[] = []
  let channel: FakeChannel<unknown> | null = null
  const invokeFn = async (command: string, args: Record<string, unknown>) => {
    calls.push({ command, args })
    if (command === 'llm_request') {
      queueMicrotask(() => script((m) => channel?.onmessage?.(m)))
    }
    return null
  }
  const createChannel = <T,>() => {
    channel = { onmessage: null }
    return channel as unknown as FakeChannel<T>
  }
  return { calls, invokeFn, createChannel }
}

async function collect(iterable: AsyncIterable<string>): Promise<string[]> {
  const out: string[] = []
  for await (const piece of iterable) out.push(piece)
  return out
}

describe('createTransport', () => {
  it('把通道里的数据按顺序交出来', async () => {
    const h = harness((emit) => {
      emit({ type: 'delta', data: 'a' })
      emit({ type: 'delta', data: 'b' })
      emit({ type: 'end' })
    })
    const transport = createTransport(h)
    await expect(collect(transport.stream(call))).resolves.toEqual(['a', 'b'])
  })

  it('提前退出会调 llm_abort', async () => {
    const h = harness((emit) => {
      emit({ type: 'delta', data: 'a' })
      emit({ type: 'delta', data: 'b' })
      emit({ type: 'end' })
    })
    const transport = createTransport(h)
    for await (const piece of transport.stream(call)) {
      expect(piece).toBe('a')
      break
    }
    expect(h.calls.map((c) => c.command)).toEqual(['llm_request', 'llm_abort'])
    expect(h.calls[1].args).toEqual({ id: 'req-1' })
  })

  it('错误事件抛出带 code 的异常', async () => {
    const h = harness((emit) => {
      emit({ type: 'error', kind: 'http', status: 401, message: 'bad key' })
    })
    const transport = createTransport(h)
    await expect(collect(transport.stream(call))).rejects.toMatchObject({ code: 'auth', status: 401 })
  })

  it('命令本身失败也转成异常', async () => {
    const transport = createTransport({
      invokeFn: async () => {
        throw new Error('ipc down')
      },
      createChannel: <T,>() => ({ onmessage: null }) as FakeChannel<T>,
    })
    await expect(collect(transport.stream(call))).rejects.toMatchObject({ code: 'server' })
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/services/llm/transport.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现**

`createTransport` 的 `stream` 是一个 async generator：建一个待决队列（`pending: Array<{ resolve, reject }>` + `items: Array<string | Error | null>`），把 `channel.onmessage` 接成推入 + 唤醒；`invokeFn('llm_request', { call, onEvent: channel })` 的拒绝转成 `llmError('server', ...)` 推入；`delta` 推入字符串，`end` 推入 `null` 结束，`error` 推入 `mapFailure(...)`。生成器循环取项，遇 `Error` 抛出，遇 `null` 返回；`finally` 里调 `invokeFn('llm_abort', { id })` 并吞掉其错误。默认 `invokeFn` 为 `@tauri-apps/api/core` 的 `invoke`，默认 `createChannel` 为 `new Channel<T>()`。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test src/services/llm/transport.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/services/llm/transport.ts src/services/llm/transport.test.ts
git commit -m "feat(llm): 通道到异步迭代器的传输层"
```

---

### Task 7: `createLlmService` 与插件装配

**Files:**
- Create: `src/services/llm/index.ts`
- Modify: `src/lib/plugin-api.ts:124-129`（`PluginServices` 加 `llm`）
- Modify: `src/services/plugin-runtime.ts:129-134`
- Modify: `src/lib/card-context.ts:86-95`、`:121-130`
- Test: `src/services/llm/index.test.ts`

**Interfaces:**
- Consumes: `chatUrl`、`toOpenAiBody`、`readDelta`（Task 5）、`createTransport`（Task 6）、`loadSettings`（Task 1）。
- Produces: `createLlmService(deps?: LlmServiceDeps): LlmService`、`LlmServiceDeps`（`loadConfig?`、`transport?`、`newId?`），并 `export type { LlmConfig } from './openai'` 供设置页与测试引用。

- [ ] **Step 1: 写失败测试**

```ts
import { describe, it, expect } from 'vitest'
import { createLlmService, type LlmConfig } from './index'
import type { LlmCall, LlmTransport } from './transport'

const allowed: LlmConfig = {
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  temperature: 0.7,
  maxTokens: 1024,
  allowPlugins: true,
}

function fakeTransport(data: string[]) {
  const calls: LlmCall[] = []
  const transport: LlmTransport = {
    async *stream(call) {
      calls.push(call)
      for (const piece of data) yield piece
    },
  }
  return { calls, transport }
}

describe('createLlmService.chat', () => {
  it('把 data 载荷解析成文本', async () => {
    const t = fakeTransport(['{"choices":[{"delta":{"content":"你"}}]}', '[DONE]'])
    const llm = createLlmService({ loadConfig: async () => allowed, transport: t.transport })
    const out: string[] = []
    for await (const piece of llm.chat({ messages: [{ role: 'user', content: 'hi' }] })) out.push(piece)
    expect(out).toEqual(['你'])
    expect(t.calls[0].url).toBe('https://api.openai.com/v1/chat/completions')
    expect(t.calls[0].body.model).toBe('gpt-4o-mini')
  })

  it('关掉开关时抛 config 错误，不发请求', async () => {
    const t = fakeTransport([])
    const llm = createLlmService({
      loadConfig: async () => ({ ...allowed, allowPlugins: false }),
      transport: t.transport,
    })
    await expect(async () => {
      for await (const _ of llm.chat({ messages: [{ role: 'user', content: 'hi' }] })) void _
    }).rejects.toMatchObject({ code: 'config' })
    expect(t.calls).toHaveLength(0)
  })

  it('空消息列表抛 config 错误', async () => {
    const t = fakeTransport([])
    const llm = createLlmService({ loadConfig: async () => allowed, transport: t.transport })
    await expect(
      async () => {
        for await (const _ of llm.chat({ messages: [] })) void _
      }
    ).rejects.toMatchObject({ code: 'config' })
  })
})

describe('createLlmService.complete', () => {
  it('拼成一整段', async () => {
    const t = fakeTransport(['{"choices":[{"delta":{"content":"你"}}]}', '{"choices":[{"delta":{"content":"好"}}]}'])
    const llm = createLlmService({ loadConfig: async () => allowed, transport: t.transport })
    await expect(llm.complete({ messages: [{ role: 'user', content: 'hi' }] })).resolves.toBe('你好')
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/services/llm/index.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现 `createLlmService`**

`chat` 是 async generator：取配置（默认 `loadSettings().llm`），`allowPlugins` 为假或 `messages` 为空就 `throw llmError('config', ...)`；用 `toOpenAiBody` 拼 body、`chatUrl` 拼地址、`newId()` 生成 id（默认 `crypto.randomUUID()`）；`for await` 里对每个 `data` 调 `readDelta`，非 null 就 `yield`。`complete` 用 `for await` 累加后返回。捕获到非 `LlmError` 时用 `toLlmError` 包一层。

- [ ] **Step 4: 接进插件上下文**

`PluginServices` 加 `llm: LlmService`；`plugin-runtime.ts` 的 `services` 对象加 `llm: createLlmService()`；`card-context.ts` 的 options 加 `llm?: LlmService`，card `services` 里加 `llm: options.llm ?? createLlmService()`。

- [ ] **Step 5: 跑测试与类型检查**

Run: `pnpm test src/services/llm && pnpm build`
Expected: 测试 PASS，`vue-tsc` 通过（`PluginServices` 补齐后不再缺属性）。

- [ ] **Step 6: 提交**

```bash
git add src/services/llm/index.ts src/services/llm/index.test.ts src/lib/plugin-api.ts src/services/plugin-runtime.ts src/lib/card-context.ts
git commit -m "feat(llm): 插件可通过 services.llm 调用模型"
```

---

### Task 8: 设置窗「模型」页签

**Files:**
- Create: `src/windows/settings/LlmPane.vue`
- Modify: `src/windows/settings/SettingsPage.vue:19-24`、`:40-55`

**Interfaces:**
- Consumes: `Settings['llm']`（Task 1）、`createLlmService`（Task 7）、命令 `llm_set_key` / `llm_key_status` / `llm_clear_key`（Task 3）。

- [ ] **Step 1: 写页签**

`SettingsPage.vue`：`TabId` 加 `'llm'`，`TABS` 在「功能面板」与「插件」之间插入 `{ id: 'llm', label: '模型' }`，窗格链里加 `<LlmPane v-else-if="active === 'llm'" :settings="settings" @update="update" />`，顺序注释改成「通用 → 主题 → 宠物 → 功能面板 → 模型 → 插件 → 关于（§8.6）」。

- [ ] **Step 2: 写 `LlmPane.vue`**

四个 `DpSection`：

1. **服务**：`DpRow label="接口地址"` 里放 `class="dp-input"` 的 text 输入（`settings.llm.baseUrl`，`@change` 走 `update({ llm: { baseUrl } })`）；`DpRow label="API Key"` 里放 `type="password"` 的 `dp-input`（绑定组件内 `draftKey`，不写进设置）+ `dp-btn`「保存」+「清除」，`#hint` 显示 `已保存` / `未设置`（挂载时 `invoke<boolean>('llm_key_status')` 写入 `keySaved`）；再一行 `#hint` 说明「Key 保存在本机，插件拿不到」。保存按钮：`draftKey` 为空时禁用，点击 `invoke('llm_set_key', { key: draftKey })`，成功后清空 `draftKey`、`keySaved = true`、提示「已保存」；清除按钮：`invoke('llm_clear_key')`，成功后 `keySaved = false`、提示「已清除」。
2. **模型**：模型名（`dp-input`）、温度（`dp-number` `min="0" max="2" step="0.1"`）、最大回复（`dp-number` `min="1" max="32000" step="256"`），都写回 `update({ llm: { ... } })`。
3. **插件**：`DpCheck` 绑 `settings.llm.allowPlugins`，文案「允许插件调用模型」，`#hint` 写明会消耗 Key 的额度。
4. **连接**：`dp-btn primary`「测试连接」+ `.dp-message`（`ok` / `error` 修饰类）显示结果；按钮在 `keySaved` 为假或请求中时禁用；点击用 `createLlmService().complete({ messages: [{ role: 'user', content: 'ping' }], maxTokens: 16 })`，成功显示「连接成功」，失败显示 `err.message`。

所有 `data-testid` 前缀 `llm-`（如 `llm-base-url`、`llm-key`、`llm-key-save`、`llm-test`）。

- [ ] **Step 3: 类型检查与构建**

Run: `pnpm build`
Expected: PASS，无 `font-size` 硬编码告警（样式只用既有 `dp-*` 类）。

- [ ] **Step 4: 手动验证**

Run: `pnpm tauri dev`，打开设置 → 模型：
- 填一个真实 Key 保存，提示变「已保存」；关掉窗口重开仍是「已保存」。
- 填错 Key 点「测试连接」，看到 `HTTP 401` 的错误提示（不是白屏或挂起）。
- 关掉「允许插件调用模型」，用一个插件调 `ctx.services.llm.complete(...)`，应立刻抛 `code === 'config'`。

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/LlmPane.vue src/windows/settings/SettingsPage.vue
git commit -m "feat(settings): 模型页签配置接口地址与 Key"
```

---

### Task 9: 文档与文档一致性测试

**Files:**
- Modify: `docs/plugin-api.md:147-199`（「其余服务」下新增小节）
- Modify: `docs/plugin-guide.md`（「## 7. 事件、宠物、通知、命令」之后新增一节）

**Interfaces:**
- Consumes: `LlmService` 形状（Task 2）。

- [ ] **Step 1: 在 `docs/plugin-api.md` 的「其余服务」里加 `### LlmService（services.llm）`**

内容必须与接口一致：签名、`model` 缺省来自设置、`break` 即中断、错误按 `code` 分支（列出六个值）、`complete()` 是非流式捷径。示例只用 `ctx.services.llm` / `card.services.llm` 这两个真实成员，不要引入不存在的服务名。

- [ ] **Step 2: 在 `docs/plugin-guide.md` 加一节用法**

标题形如 `## 8. 调用大模型`（后续章节号顺延前先检查有没有交叉引用的编号），给一段十几行的可运行示例：拿到增量往 `el.textContent` 追加、`break` 中断、`try/catch` 里判 `code`。说明 Key 由用户在设置里填、插件拿不到，且这是会花钱的操作，别在渲染循环里调。

- [ ] **Step 3: 跑文档一致性测试**

Run: `pnpm test src/services/plugin-docs.test.ts`
Expected: PASS。若报「文档提到不存在的成员」，说明写了接口里没有的名字，改文档；若报「路径不存在」，说明写了还没建的示例文件路径，删掉或改成真实路径。

- [ ] **Step 4: 全量测试与构建**

Run: `pnpm test && pnpm build && cargo test --manifest-path src-tauri/Cargo.toml`
Expected: 三者全绿。

- [ ] **Step 5: 提交**

```bash
git add docs/plugin-api.md docs/plugin-guide.md
git commit -m "docs: 补充 llm 服务用法"
```
