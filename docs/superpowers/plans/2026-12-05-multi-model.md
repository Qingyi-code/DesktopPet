# 多模型与插件模型选择实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 设置里维护多条模型（OpenAI 兼容 / 诗酱），插件可列出并指定模型、控制思考等级与上下文条数，聊天插件按会话保存这三个选择。

**Architecture:** `Settings.llm` 从单组配置改成模型数组 + `activeId` + 总开关；每模型密钥由 Rust 存在独立的 `llm-keys.json`。Rust 按 `modelId` 查配置与密钥，OpenAI 走 SSE，诗酱走整包 JSON 并在 Rust 注入访问码。TS 适配器负责选模型、裁上下文、拼请求体、解析两类响应。设置页用模型列表 + `Teleport` 浮层；聊天插件把模型/思考/上下文存进会话索引。

**Tech Stack:** TypeScript + Vue 3 + Vitest；Rust + Tauri 2.13 + `reqwest`（rustls）+ `futures-util`。

**Spec:** `docs/superpowers/specs/2026-12-05-multi-model-design.md`

## Global Constraints

- 默认值只在 `src/services/llm/models.ts` 与 `DEFAULT_SETTINGS` 维护；Rust 不写默认值。
- 默认 OpenAI：`https://api.openai.com/v1` / `gpt-4o-mini` / 温度 `0.7` / 最大回复 `1024`。默认诗酱：`http://127.0.0.1:7863`。
- 密钥/访问码只存 `<appData>/llm-keys.json`，Unix 权限 `0600`；不进 `settings.json`，不经渲染层传 URL。
- 插件接口保持 `chat()` 文本流；新增 `listModels()`、`modelId`、`thinking`、`contextMessages`。
- 诗酱只发最后一条 `user`、只取第一张 `data:image/` 图片、整段返回、`media` 丢弃；不支持的参数忽略，不报错。
- 思考等级 `off` 不写入请求体；`low/medium/high` 只映射 `reasoning_effort`，且只对 OpenAI 类型。
- 上下文 `contextMessages` = 保留多少条非 system 历史（不含最后一条）；`0` = 只发最后一条；system 始终保留。
- 设置 UI 复用 `DpSection` / `DpRow` / `DpRadio` / `DpCheck` 与 `dp-*` 类；模型列表行与浮层卡片允许自定义结构，但字号用 `--dp-font-*` token，不写死 `font-size`。
- 改 `docs/*.md` 后必须过 `src/services/plugin-docs.test.ts`：文档里的 `services.x`、`ctx.x` 与仓库路径必须真实存在。
- 聊天插件产物要重新构建并复制：`npx vite build --config plugins-src/chat/vite.config.js`，再复制 `dist/index.js` 与 `dist/manifest.json` 到 `plugins/com.desktoppet.chat/`。

## Review Focus

- 旧设置 + 旧 `llm-key.json` 升级：用户还没打开设置页时，`default` 模型仍能读到旧地址与旧 Key；一旦走新结构，旧字段不再被读取。
- 模型被删 / `modelId` 不存在：`listModels` 只返回安全字段，`chat` 抛 `config`，聊天插件回落到使用中模型而不是崩溃。
- 诗酱带图或带历史：只发最后一条用户消息、只传第一张 data URL 图片，`/chat_image` 与 `/chat` 不混用。
- 思考等级与上下文：`off` 不能出现在 OpenAI 请求体；诗酱不能因为带了这些参数而报错；上下文裁剪后不能以 assistant 开头。
- 浮层层级：右侧内容之上、左侧导航之下；点空白关闭；`.settings-pane` 的 `overflow: auto` 不能把浮层裁掉。

---

### Task 1: 模型类型、默认值与设置迁移

**Files:**
- Create: `src/services/llm/models.ts`
- Create: `src/services/llm/models.test.ts`
- Modify: `src/lib/plugin-api.ts:132-172`（`LlmRequest` / `LlmService`，新增模型与思考类型）
- Modify: `src/services/settings.ts:7-101`、`:130-168`（`Settings['llm']`、`DEFAULT_SETTINGS`、`mergeSettings`）
- Modify: `src/services/settings.test.ts`（替换旧 `llm` 断言，增加迁移用例）
- Modify: `src/windows/settings/useSettings.test.ts:22-31`（`llm.model` → `llm.models` / `activeId`）

**Interfaces:**
- Consumes: 现有 `mergeSettings` 的 `mergeRecord` 与 `clampNumber`。
- Produces:
  - `LlmThinking = 'off' | 'low' | 'medium' | 'high'`
  - `LlmModelType = 'openai' | 'shijiang'`
  - `LlmModelInfo`（`id` / `name` / `type` / `active` / `capabilities`）
  - `LlmRequest` 新增 `modelId?`、`thinking?`、`contextMessages?`
  - `LlmService.listModels()`
  - `LlmModelConfig`、`createModel`、`normalizeLlmModels`、`normalizeActiveId`、`toModelInfo`、`supportedThinking`、`normalizeThinking`、`normalizeContextMessages`
  - `Settings['llm'] = { models: LlmModelConfig[]; activeId: string | null; allowPlugins: boolean }`

- [ ] **Step 1: 写失败测试**

`src/services/llm/models.test.ts`：

```ts
import { describe, expect, it } from 'vitest'
import {
  CONTEXT_OPTIONS,
  createModel,
  normalizeActiveId,
  normalizeContextMessages,
  normalizeLlmModels,
  normalizeThinking,
  toModelInfo,
} from './models'

it('旧 llm 字段迁成 default 模型', () => {
  const models = normalizeLlmModels(undefined, {
    baseUrl: 'http://old/v1',
    model: 'm',
    temperature: 1.2,
    maxTokens: 9,
  })
  expect(models).toEqual([
    {
      id: 'default',
      name: 'OpenAI',
      type: 'openai',
      baseUrl: 'http://old/v1',
      model: 'm',
      temperature: 1.2,
      maxTokens: 9,
    },
  ])
})

it('显式空数组保持为空', () => {
  expect(normalizeLlmModels([], null)).toEqual([])
})

it('坏项补名字、去重、夹数值', () => {
  const models = normalizeLlmModels(
    [
      { id: 'a', name: '', type: 'shijiang', baseUrl: 'http://s' },
      { id: 'a', name: '重复', type: 'openai' },
      { id: '', name: '无 id', type: 'openai' },
      { id: 'b', name: 'B', type: 'openai', temperature: 9, maxTokens: 0 },
    ],
    null
  )
  expect(models.map((m) => m.id)).toEqual(['a', 'b'])
  expect(models[0]).toMatchObject({ type: 'shijiang', name: '未命名模型', baseUrl: 'http://s' })
  expect(models[1]).toMatchObject({ temperature: 2, maxTokens: 1 })
})

it('activeId 不在列表时落到第一条', () => {
  const models = [createModel('openai', 'a'), createModel('openai', 'b')]
  expect(normalizeActiveId('missing', models)).toBe('a')
  expect(normalizeActiveId(null, models)).toBe('a')
  expect(normalizeActiveId('b', models)).toBe('b')
  expect(normalizeActiveId('a', [])).toBeNull()
})

it('思考与上下文归一化', () => {
  expect(normalizeThinking('high', ['off'])).toBe('off')
  expect(normalizeThinking('high', ['off', 'high'])).toBe('high')
  expect(normalizeContextMessages(12)).toBe(10)
  expect(normalizeContextMessages(18)).toBe(20)
  expect(normalizeContextMessages(-3)).toBe(0)
  expect(normalizeContextMessages('x')).toBe(40)
  expect(CONTEXT_OPTIONS).toEqual([0, 5, 10, 20, 40])
})

it('能力按类型给出', () => {
  const openai = toModelInfo(createModel('openai', 'a'), 'a')
  expect(openai).toMatchObject({
    active: true,
    capabilities: { streaming: true, context: true, images: true },
  })
  expect(openai.capabilities.thinking).toEqual(['off', 'low', 'medium', 'high'])
  const shijiang = toModelInfo(createModel('shijiang', 's'), 'a')
  expect(shijiang).toMatchObject({
    active: false,
    capabilities: { streaming: false, context: false, images: true, thinking: [] },
  })
})
```

`src/services/settings.test.ts` 追加：

```ts
it('旧 llm 组迁成一条模型并清掉旧字段', () => {
  const s = mergeSettings({
    llm: { baseUrl: 'http://old/v1', model: 'm', temperature: 1, maxTokens: 9, allowPlugins: false },
  })
  expect(s.llm.models).toHaveLength(1)
  expect(s.llm.models[0]).toMatchObject({
    id: 'default',
    type: 'openai',
    baseUrl: 'http://old/v1',
    model: 'm',
  })
  expect(s.llm.activeId).toBe('default')
  expect(s.llm.allowPlugins).toBe(false)
  expect('baseUrl' in s.llm).toBe(false)
})

it('显式空模型列表不被默认值补回', () => {
  const s = mergeSettings({ llm: { models: [] } })
  expect(s.llm.models).toEqual([])
  expect(s.llm.activeId).toBeNull()
  expect(DEFAULT_SETTINGS.llm.models).toHaveLength(1)
})
```

`src/windows/settings/useSettings.test.ts` 的 llm 用例改成：

```ts
it('改别的分组不会丢掉 llm 组', () => {
  const next = applyPatch(DEFAULT_SETTINGS, { general: { colorMode: 'dark' } })
  expect(next.llm.models).toEqual(DEFAULT_SETTINGS.llm.models)
})

it('llm 分组可单独改 activeId，模型列表保持', () => {
  const next = applyPatch(DEFAULT_SETTINGS, { llm: { activeId: 'other' } })
  expect(next.llm.activeId).toBe('other')
  expect(next.llm.models).toHaveLength(1)
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/services/llm/models.test.ts src/services/settings.test.ts src/windows/settings/useSettings.test.ts`
Expected: FAIL，`models.ts` 不存在或 `s.llm.models` 为 `undefined`。

- [ ] **Step 3: 实现类型与迁移**

`src/services/llm/models.ts` 实现：

```ts
import type { LlmModelInfo, LlmModelType, LlmThinking } from '../../lib/plugin-api'

export interface OpenAiModelConfig { id: string; name: string; type: 'openai'; baseUrl: string; model: string; temperature: number; maxTokens: number }
export interface ShijiangModelConfig { id: string; name: string; type: 'shijiang'; baseUrl: string }
export type LlmModelConfig = OpenAiModelConfig | ShijiangModelConfig

export const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1'
export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini'
export const DEFAULT_SHJIANG_BASE_URL = 'http://127.0.0.1:7863'
export const THINKING_LEVELS: LlmThinking[] = ['off', 'low', 'medium', 'high']
export const CONTEXT_OPTIONS = [0, 5, 10, 20, 40] as const
export const DEFAULT_CONTEXT_MESSAGES = 40

export function createModel(type: LlmModelType, id: string, name?: string): LlmModelConfig
export function normalizeLlmModels(raw: unknown, legacy?: Record<string, unknown> | null): LlmModelConfig[]
export function normalizeActiveId(raw: unknown, models: LlmModelConfig[]): string | null
export function supportedThinking(type: LlmModelType): LlmThinking[]
export function toModelInfo(model: LlmModelConfig, activeId: string | null): LlmModelInfo
export function normalizeThinking(value: unknown, supported: LlmThinking[]): LlmThinking
export function normalizeContextMessages(value: unknown): number
```

实现细节：

- `createModel('openai', id, name = 'OpenAI')` 返回默认地址/模型名/温度/最大回复；`createModel('shijiang', id, name = '诗酱')` 返回默认地址。
- `normalizeLlmModels`：`raw` 是数组时逐项清洗，空数组直接返回空；不是数组时，用 `legacy` 的旧字段构造一条 `default` 模型，没有旧字段就用 `createModel('openai','default','OpenAI')`。坏项丢弃，id 去重，名字空补 `未命名模型`。
- `normalizeContextMessages`：非数字回落 40，夹到 0–40 后取最接近的 `CONTEXT_OPTIONS`。
- `toModelInfo`：OpenAI `streaming/context/images` 全 `true`，`thinking` 四档；诗酱 `streaming/context` 为 `false`、`images` 为 `true`、`thinking` 为 `[]`。
- `close` 的 OpenAI 数值夹取复用与 `settings.ts` 相同的边界。

`src/services/settings.ts`：

- 引入 `LlmModelConfig` 与 `createModel` / `normalizeLlmModels` / `normalizeActiveId`。
- `DEFAULT_SETTINGS.llm`：
  ```ts
  llm: {
    models: [createModel('openai', 'default', 'OpenAI')],
    activeId: 'default',
    allowPlugins: true,
  },
  ```
- `mergeSettings` 在 `mergeRecord` 后：
  - 取原始 `parsed.llm` 作为 `rawLlm`；`rawLlm.models === undefined` 时把 `rawLlm` 作为 `legacy`。
  - `llm.models = normalizeLlmModels(rawLlm?.models, legacy)`。
  - `llm.activeId = normalizeActiveId(rawLlm?.activeId, llm.models)`。
  - `allowPlugins` 非布尔回落 `true`。
  - `delete llm.baseUrl`、`delete llm.model`、`delete llm.temperature`、`delete llm.maxTokens`。
- `Settings` 与 `SettingsPatch` 随类型自动更新；`applyPatch` 的浅合并保留数组替换语义。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test src/services/llm/models.test.ts src/services/settings.test.ts src/windows/settings/useSettings.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/lib/plugin-api.ts src/services/llm/models.ts src/services/llm/models.test.ts src/services/settings.ts src/services/settings.test.ts src/windows/settings/useSettings.test.ts
git commit -m "feat: 多模型设置结构与迁移"
```

---

### Task 2: 每模型密钥存储（Rust）

**Files:**
- Modify: `src-tauri/src/llm_key.rs`
- Test: `src-tauri/src/llm_key.rs` 内 `mod tests`

**Interfaces:**
- Consumes: 现有 `app_data` 与 `settings_path` 同目录约定。
- Produces:
  - `keys_path(root) -> PathBuf`（`llm-keys.json`）
  - `legacy_key_path(root) -> PathBuf`（`llm-key.json`）
  - `read_api_key(root, model_id) -> Option<String>`
  - `write_api_key(root, model_id, key) -> Result<(), String>`
  - `clear_api_key(root, model_id) -> Result<(), String>`
  - 命令 `llm_set_key(modelId, key)` / `llm_key_status(modelId) -> bool` / `llm_clear_key(modelId)`

- [ ] **Step 1: 写失败测试**

在 `src-tauri/src/llm_key.rs` 的测试模块追加：

```rust
#[test]
fn keys_are_isolated_per_model() {
    let dir = temp_dir("isolated");
    write_api_key(&dir, "a", "ka").unwrap();
    write_api_key(&dir, "b", "kb").unwrap();
    assert_eq!(read_api_key(&dir, "a").as_deref(), Some("ka"));
    assert_eq!(read_api_key(&dir, "b").as_deref(), Some("kb"));
    clear_api_key(&dir, "a").unwrap();
    assert_eq!(read_api_key(&dir, "a"), None);
    assert_eq!(read_api_key(&dir, "b").as_deref(), Some("kb"));
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn legacy_key_is_the_default_fallback() {
    let dir = temp_dir("legacy");
    fs::write(legacy_key_path(&dir), r#"{"apiKey":"old"}"#).unwrap();
    assert_eq!(read_api_key(&dir, "default").as_deref(), Some("old"));
    assert_eq!(read_api_key(&dir, "other"), None);
    write_api_key(&dir, "default", "new").unwrap();
    assert_eq!(read_api_key(&dir, "default").as_deref(), Some("new"));
    assert!(!legacy_key_path(&dir).exists());
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn keys_file_is_owner_only() {
    let dir = temp_dir("mode");
    write_api_key(&dir, "a", "ka").unwrap();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mode = fs::metadata(keys_path(&dir)).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode, 0o600);
    }
    let _ = fs::remove_dir_all(&dir);
}
```

- [ ] **Step 2: 跑测试确认失败**

Run: `cargo test --manifest-path src-tauri/Cargo.toml llm_key`
Expected: FAIL，`keys_path` 不存在或 `read_api_key` 仍只收一个参数。

- [ ] **Step 3: 实现**

- 把旧的 `key_path` 改名为 `legacy_key_path`。
- `keys_path` 返回 `root.join("llm-keys.json")`。
- 用 `BTreeMap<String, String>` 读写；读失败/坏 JSON 当空表。
- `write_api_key`：读表、插入、原子写入、Unix `0600`；写 `default` 成功后删旧文件。
- `clear_api_key`：删对应项、写回；清 `default` 时删旧文件。
- `read_api_key`：先查 map；没有再对 `default` 读旧 `apiKey`。
- 命令函数加 `model_id: String` 参数，JS 侧用 `modelId` 传（Tauri 默认 camelCase 映射）。

- [ ] **Step 4: 跑测试确认通过**

Run: `cargo test --manifest-path src-tauri/Cargo.toml llm_key`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src-tauri/src/llm_key.rs
git commit -m "feat: 每个模型独立密钥与旧 Key 回退"
```

---

### Task 3: 上下文裁剪

**Files:**
- Create: `src/services/llm/context.ts`
- Create: `src/services/llm/context.test.ts`

**Interfaces:**
- Consumes: `LlmMessage`。
- Produces: `applyContext(messages: LlmMessage[], limit: number | undefined): LlmMessage[]`

- [ ] **Step 1: 写失败测试**

```ts
import { describe, expect, it } from 'vitest'
import { applyContext } from './context'

const sys = { role: 'system' as const, content: 's' }
const u1 = { role: 'user' as const, content: '1' }
const a = { role: 'assistant' as const, content: 'a' }
const u2 = { role: 'user' as const, content: '2' }

it('0 只留 system 与最后一条', () => {
  expect(applyContext([sys, u1, a, u2], 0)).toEqual([sys, u2])
})

it('1 只留最后一条历史，开头的 assistant 去掉', () => {
  expect(applyContext([sys, u1, a, u2], 1)).toEqual([sys, u2])
})

it('2 留最近两条历史', () => {
  expect(applyContext([sys, u1, a, u2], 2)).toEqual([sys, u1, a, u2])
})

it('不传或非有限数字不裁剪', () => {
  expect(applyContext([sys, u1, a, u2], undefined)).toEqual([sys, u1, a, u2])
  expect(applyContext([sys, u1, a, u2], Number.NaN)).toEqual([sys, u1, a, u2])
})

it('system 无论在哪都保留，越界夹到 0–100', () => {
  expect(applyContext([u1, sys, a, u2], 0)).toEqual([sys, u2])
  expect(applyContext([sys, u1, a, u2], 999)).toEqual([sys, u1, a, u2])
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/services/llm/context.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现 `applyContext`**

- `limit` 非有限数字 → 原样返回。
- `limit` 夹到 `0–100` 并向下取整。
- 统计非 system 消息；找到倒数第 `limit + 1` 条非 system 的下标作为裁剪起点。
- 保留起点之后的全部消息，加上起点之前的所有 system 消息（保持原有相对顺序）。
- 裁剪后如果第一条非 system 是 assistant，连续丢掉直到 user 或空。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test src/services/llm/context.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/services/llm/context.ts src/services/llm/context.test.ts
git commit -m "feat: LLM 上下文按历史条数裁剪"
```

---

### Task 4: 诗酱适配器

**Files:**
- Create: `src/services/llm/shijiang.ts`
- Create: `src/services/llm/shijiang.test.ts`

**Interfaces:**
- Consumes: `LlmRequest`、`llmError`。
- Produces:
  - `ShijiangCall = { endpoint: 'chat' | 'chat_image'; body: { message: string; image?: string } }`
  - `toShijiangCall(req: LlmRequest): ShijiangCall`
  - `readShijiangReply(data: string): string | null`

- [ ] **Step 1: 写失败测试**

```ts
import { describe, expect, it } from 'vitest'
import { readShijiangReply, toShijiangCall } from './shijiang'

it('只取最后一条 user，丢弃 system 与历史', () => {
  expect(
    toShijiangCall({
      messages: [
        { role: 'system', content: '人设' },
        { role: 'user', content: '旧问题' },
        { role: 'assistant', content: '旧回答' },
        { role: 'user', content: '新问题' },
      ],
    })
  ).toEqual({ endpoint: 'chat', body: { message: '新问题' } })
})

it('分片数组拼文字，只取第一张 data URL 图片', () => {
  expect(
    toShijiangCall({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: '看这个' },
            { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AA' } },
            { type: 'image_url', image_url: { url: 'data:image/png;base64,BB' } },
          ],
        },
      ],
    })
  ).toEqual({
    endpoint: 'chat_image',
    body: { message: '看这个', image: 'data:image/jpeg;base64,AA' },
  })
})

it('没有用户消息或内容为空抛 config', () => {
  expect(() => toShijiangCall({ messages: [{ role: 'assistant', content: 'x' }] })).toThrowError(
    /用户消息/
  )
  expect(() => toShijiangCall({ messages: [{ role: 'user', content: '   ' }] })).toThrowError(
    /用户消息/
  )
})

it('解析 reply，media 丢弃，坏 JSON 抛 server', () => {
  expect(readShijiangReply('{"reply":"你好","media":[{"url":"/x.png"}]}')).toBe('你好')
  expect(readShijiangReply('{"reply":""}')).toBeNull()
  expect(readShijiangReply('{"media":[]}')).toBeNull()
  expect(() => readShijiangReply('<html>')).toThrowError(/JSON/)
  expect(() => readShijiangReply('{"reply":42}')).toThrowError(/reply/)
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/services/llm/shijiang.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现**

- `toShijiangCall` 从后往前找 `role === 'user'`；找不到抛 `llmError('config', '诗酱需要一条用户消息')`。
- `content` 是字符串直接用；数组拼接所有 `text` 分片（`\n` 连接），取第一个 `image_url` 且 URL 以 `data:image/` 开头。
- 文字 `trim()` 为空且没有图片 → `config`。
- `readShijiangReply`：`JSON.parse` 失败抛 `llmError('server', '诗酱返回的不是 JSON')`；`reply` 不是字符串抛 `server`；空串或缺失返回 `null`。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test src/services/llm/shijiang.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/services/llm/shijiang.ts src/services/llm/shijiang.test.ts
git commit -m "feat: 诗酱聊天适配器"
```

---

### Task 5: LLM 服务路由与传输形状

**Files:**
- Modify: `src/services/llm/index.ts`
- Modify: `src/services/llm/openai.ts`
- Modify: `src/services/llm/transport.ts`
- Modify: `src/services/llm/index.test.ts`
- Modify: `src/services/llm/openai.test.ts`
- Modify: `src/services/llm/transport.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `Settings`/`LlmModelInfo`，Task 3 的 `applyContext`，Task 4 的 `toShijiangCall`/`readShijiangReply`。
- Produces:
  - `LlmEndpoint = 'chat_completions' | 'chat' | 'chat_image'`
  - `LlmCall = { id: string; modelId: string; endpoint: LlmEndpoint; body: Record<string, unknown> }`
  - `createLlmService(deps?: { loadSettings?; transport?; newId?; ignorePluginGate? })`
  - `toOpenAiBody(req, model)`：`off` 不带 `reasoning_effort`，其余档位写入

- [ ] **Step 1: 写失败测试**

`src/services/llm/index.test.ts` 从 `../settings` 导入 `DEFAULT_SETTINGS`，用两份模型配置：

```ts
const openai = {
  id: 'o1', name: 'OpenAI', type: 'openai' as const,
  baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', temperature: 0.7, maxTokens: 1024,
}
const shijiang = { id: 's1', name: '诗酱', type: 'shijiang' as const, baseUrl: 'http://127.0.0.1:7863' }
const base = { ...DEFAULT_SETTINGS, llm: { models: [openai, shijiang], activeId: 'o1', allowPlugins: true } }

it('listModels 只给安全字段并标出使用中', async () => {
  const llm = createLlmService({ loadSettings: async () => base })
  const models = await llm.listModels()
  expect(models.map((m) => [m.id, m.active, m.capabilities.context])).toEqual([
    ['o1', true, true],
    ['s1', false, false],
  ])
  expect(JSON.stringify(models)).not.toContain('api.openai.com')
})

it('关闭总开关时 listModels 与 chat 都抛 config', async () => {
  const settings = { ...base, llm: { ...base.llm, allowPlugins: false } }
  const llm = createLlmService({ loadSettings: async () => settings })
  await expect(llm.listModels()).rejects.toMatchObject({ code: 'config' })
  await expect(drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }] }))).rejects.toMatchObject({ code: 'config' })
})

it('指定不存在的模型抛 config', async () => {
  const llm = createLlmService({ loadSettings: async () => base })
  await expect(drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }], modelId: 'nope' }))).rejects.toMatchObject({ code: 'config' })
})

it('一条模型都没有时抛 config', async () => {
  const settings = { ...base, llm: { models: [], activeId: null, allowPlugins: true } }
  const llm = createLlmService({ loadSettings: async () => settings })
  await expect(drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }] }))).rejects.toMatchObject({ code: 'config' })
})

it('OpenAI 类型带 thinking 与上下文裁剪', async () => {
  const t = fakeTransport(['{"choices":[{"delta":{"content":"好"}}]}'])
  const llm = createLlmService({ loadSettings: async () => base, transport: t.transport, newId: () => 'id-1' })
  await drain(llm.chat({
    messages: [
      { role: 'system', content: 's' },
      { role: 'user', content: '旧' },
      { role: 'assistant', content: '旧答' },
      { role: 'user', content: '新' },
    ],
    thinking: 'high',
    contextMessages: 0,
  }))
  expect(t.calls[0]).toMatchObject({ id: 'id-1', modelId: 'o1', endpoint: 'chat_completions' })
  expect(t.calls[0].body.reasoning_effort).toBe('high')
  expect(t.calls[0].body.messages).toEqual([
    { role: 'system', content: 's' },
    { role: 'user', content: '新' },
  ])
})

it('thinking=off 不写 reasoning_effort', async () => {
  const t = fakeTransport(['[DONE]'])
  const llm = createLlmService({ loadSettings: async () => base, transport: t.transport })
  await drain(llm.chat({ messages: [{ role: 'user', content: 'hi' }], thinking: 'off' }))
  expect(t.calls[0].body).not.toHaveProperty('reasoning_effort')
})

it('诗酱只发最后一条 user，整段一次产出', async () => {
  const t = fakeTransport(['{"reply":"你好"}'])
  const llm = createLlmService({ loadSettings: async () => base, transport: t.transport })
  await expect(drain(llm.chat({
    messages: [
      { role: 'system', content: '人设' },
      { role: 'user', content: '旧' },
      { role: 'user', content: '新' },
    ],
    modelId: 's1',
    thinking: 'high',
    contextMessages: 0,
  }))).resolves.toEqual(['你好'])
  expect(t.calls[0]).toMatchObject({
    modelId: 's1',
    endpoint: 'chat',
    body: { message: '新' },
  })
  expect(t.calls[0].body).not.toHaveProperty('messages')
})
```

`openai.test.ts` 追加 `reasoning_effort` 的断言；`transport.test.ts` 把 `LlmCall` 改成带 `modelId`/`endpoint`，断言 invoke 收到 `{ call, onEvent }`。

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/services/llm`
Expected: FAIL，`listModels` 不存在、`LlmCall` 类型不匹配。

- [ ] **Step 3: 实现**

`transport.ts`：

```ts
export type LlmEndpoint = 'chat_completions' | 'chat' | 'chat_image'
export interface LlmCall {
  id: string
  modelId: string
  endpoint: LlmEndpoint
  body: Record<string, unknown>
}
```

`openai.ts`：

- `toOpenAiBody(req, model: Pick<OpenAiModelConfig, 'model' | 'temperature' | 'maxTokens'>)`。
- `thinking` 非空且不是 `off` 时加 `reasoning_effort`；`off` 不写。

`index.ts`：

- `LlmServiceDeps` 用 `loadSettings?: () => Promise<Settings>`，默认 `loadSettings` 来自 `../settings`。
- `listModels`：读设置、判总开关、`settings.llm.models.map((m) => toModelInfo(m, settings.llm.activeId))`。
- `chat`：判开关与空消息；按 `req.modelId ?? activeId` 找模型，找不到抛 `config`；`applyContext`；OpenAI 用 `toOpenAiBody` + `readDelta`，诗酱用 `toShijiangCall` + `readShijiangReply`；`transport.stream({ id, modelId: model.id, endpoint, body })`；`catch` 转 `toLlmError`。
- `complete` 继续消费 `chat` 后拼接。
- 删除 `export type { LlmConfig }`；测试改用 `OpenAiModelConfig`。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test src/services/llm`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/services/llm/index.ts src/services/llm/openai.ts src/services/llm/transport.ts src/services/llm/*.test.ts
git commit -m "feat: 插件可选模型、思考等级与上下文"
```

---

### Task 6: Rust 传输按模型类型分流与测试连接

**Files:**
- Modify: `src-tauri/src/llm.rs`
- Modify: `src-tauri/src/lib.rs`（注册 `llm_probe`）
- Test: `src-tauri/src/llm.rs` 内 `mod tests`

**Interfaces:**
- Consumes: Task 2 的 `read_api_key(root, model_id)`，Task 5 的 `LlmCall` 形状。
- Produces:
  - `LlmCall { id, model_id, endpoint, body }`（serde camelCase）
  - `read_model_config(root, model_id) -> Option<ModelConfig>`
  - `prepare_wire(call, config, key) -> Result<Wire, String>`
  - `Wire::OpenAi { url, key, body }` / `Wire::Shijiang { url, body }`
  - `run_wire(wire, emit)`
  - `prepare_probe(config, key) -> Result<Probe, String>`
  - `Probe::OpenAi { url, key, body }` / `Probe::Shijiang { url, body }`
  - `run_probe(probe) -> Result<(), String>`
  - 命令 `llm_probe(modelId) -> Result<(), String>`

- [ ] **Step 1: 写失败测试**

在 `llm.rs` 测试模块追加：

```rust
#[test]
fn config_is_found_by_id() {
    let dir = temp_root(
        "by-id",
        r#"{"llm":{"models":[{"id":"a","type":"openai","baseUrl":"https://x.test/v1","model":"m"},{"id":"s","type":"shijiang","baseUrl":"http://127.0.0.1:7863"}],"allowPlugins":true}}"#,
    );
    let a = read_model_config(&dir, "a").unwrap();
    assert_eq!(a.kind, "openai");
    assert_eq!(a.base_url, "https://x.test/v1");
    assert_eq!(a.model.as_deref(), Some("m"));
    let s = read_model_config(&dir, "s").unwrap();
    assert_eq!(s.kind, "shijiang");
    assert!(read_model_config(&dir, "missing").is_none());
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn legacy_config_only_works_for_default() {
    let dir = temp_root("legacy", r#"{"llm":{"baseUrl":"https://old.test/v1","allowPlugins":true}}"#);
    assert_eq!(read_model_config(&dir, "default").unwrap().base_url, "https://old.test/v1");
    assert!(read_model_config(&dir, "other").is_none());
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn shijiang_wire_injects_code_and_ignores_renderer_secrets() {
    let config = ModelConfig { kind: "shijiang".into(), base_url: "http://127.0.0.1:7863".into(), model: None, allow_plugins: true };
    let call = LlmCall {
        id: "1".into(),
        model_id: "s".into(),
        endpoint: "chat".into(),
        body: serde_json::json!({ "message": "hi", "code": "fake", "user": "evil" }),
    };
    let wire = prepare_wire(&call, &config, "real-code").unwrap();
    match wire {
        Wire::Shijiang { url, body } => {
            assert_eq!(url, "http://127.0.0.1:7863/chat");
            assert_eq!(body["code"], "real-code");
            assert_eq!(body["user"], "owner");
            assert_eq!(body["music"], "");
            assert_eq!(body["message"], "hi");
        }
        _ => panic!("expected shijiang wire"),
    }
}

#[test]
fn endpoint_must_match_model_type() {
    let config = ModelConfig { kind: "openai".into(), base_url: "https://x.test/v1".into(), model: Some("m".into()), allow_plugins: true };
    let call = LlmCall { id: "1".into(), model_id: "a".into(), endpoint: "chat".into(), body: serde_json::json!({}) };
    assert!(prepare_wire(&call, &config, "k").is_err());
}

#[test]
fn shijiang_whole_body_is_one_delta() {
    let (addr, handle) = serve_once_addr(
        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 14\r\nConnection: close\r\n\r\n{\"reply\":\"hi\"}",
    );
    let config = ModelConfig { kind: "shijiang".into(), base_url: format!("http://{addr}"), model: None, allow_plugins: true };
    let call = LlmCall { id: "1".into(), model_id: "s".into(), endpoint: "chat".into(), body: serde_json::json!({ "message": "hi" }) };
    let wire = prepare_wire(&call, &config, "code").unwrap();
    let events = collect_wire(wire);
    handle.join().unwrap();
    assert_eq!(events, vec!["delta:{\"reply\":\"hi\"}".to_string(), "end".to_string()]);
}
```

另外保留现有 SSE 测试，把 `run_call` 的调用改成 `run_wire` 或保留 `run_openai` 包装。现有的 `config_without_base_url_counts_as_not_configured` 与 `config_missing_allow_plugins_is_fail_closed` 改写为 `read_model_config` 版本：旧结构下 `default` 无 `baseUrl` 仍返回 `None`；缺 `allowPlugins` 仍返回 `false`。再追加 `prepare_probe` 的纯函数测试：

```rust
#[test]
fn probe_uses_auth_for_shijiang() {
    let config = ModelConfig { kind: "shijiang".into(), base_url: "http://127.0.0.1:7863/".into(), model: None, allow_plugins: false };
    match prepare_probe(&config, "code-1").unwrap() {
        Probe::Shijiang { url, body } => {
            assert_eq!(url, "http://127.0.0.1:7863/auth");
            assert_eq!(body, serde_json::json!({ "code": "code-1" }));
        }
        _ => panic!("expected shijiang probe"),
    }
}

#[test]
fn probe_uses_chat_completions_for_openai() {
    let config = ModelConfig { kind: "openai".into(), base_url: "https://x.test/v1".into(), model: Some("m".into()), allow_plugins: false };
    match prepare_probe(&config, "sk-1").unwrap() {
        Probe::OpenAi { url, key, body } => {
            assert_eq!(url, "https://x.test/v1/chat/completions");
            assert_eq!(key, "sk-1");
            assert_eq!(body["model"], "m");
            assert_eq!(body["stream"], false);
            assert_eq!(body["max_tokens"], 16);
        }
        _ => panic!("expected openai probe"),
    }
}
```

Shijiang 的整包测试需要服务器地址而不是完整 URL。保留现有 `serve_once` 给 OpenAI 测试，新增 `serve_once_addr(response) -> (SocketAddr, JoinHandle)`；诗酱测试用地址拼 `/chat`，OpenAI 测试继续用原来的 `/v1/chat/completions`。

- [ ] **Step 2: 跑测试确认失败**

Run: `cargo test --manifest-path src-tauri/Cargo.toml llm::`
Expected: FAIL，`LlmCall` 没有 `model_id/endpoint`，`read_model_config` 不存在。

- [ ] **Step 3: 实现**

- `LlmCall` 加 `#[serde(rename_all = "camelCase")]`。
- `ModelConfig { kind: String, base_url: String, model: Option<String>, allow_plugins: bool }`。
- `read_model_config`：`llm.models` 是数组时按 id 找，OpenAI 读该条 `model`，诗酱 `model` 为 `None`；缺失时只对 `default` 读旧 `llm.baseUrl` 与旧 `llm.model`；`allowPlugins` 缺失按 false。
- `prepare_wire`：
  - OpenAI：`endpoint == "chat_completions"`，`chat_url(base)`；`Wire::OpenAi { url, key: key.to_string(), body }`，body 原样。
  - 诗酱：`endpoint` 只能是 `chat`/`chat_image`，URL 为 `base.trim_end_matches('/') + "/" + endpoint`；body 必须是对象，插入/覆盖 `user:"owner"`、`code:key`、`music:""`。
  - 地址不是 `http(s)` 或 endpoint 不匹配 → `Err`（`llm_request` 映射成 `invalid-url`）。
- `run_wire`：OpenAI 用 `wire.key` 拼 `Authorization: Bearer`，走现有 SSE 逻辑；诗酱 `.post(url).json(body)`，非 2xx 发 `http`，2xx 空 body 发 `server`，否则发一个 `Delta { data: body }` + `End`。
- `llm_request`：先 `read_model_config(&root, &call.model_id)`，没有再判 `allowPlugins`，再 `read_api_key(&root, &call.model_id)`，再 `prepare_wire`，最后 spawn。
- `llm_probe`：读配置与 Key；`prepare_probe` 根据类型给出 `Probe::OpenAi { url, key, body }` 或 `Probe::Shijiang { url, body }`——OpenAI 用非流式 body `{ model, messages:[{role:"user",content:"ping"}], max_tokens:16, stream:false }` 打 `/chat/completions`，诗酱打 `/auth` 带 `{code}`；`run_probe` 发请求，OpenAI 用 `probe.key` 拼 `Authorization` 并要求 2xx JSON，诗酱只要求 2xx；非 2xx 返回 `HTTP <status>：<正文前 500 字>`。这个命令不检查 `allowPlugins`。
- `lib.rs` 的 `generate_handler!` 加 `llm::llm_probe`。

- [ ] **Step 4: 跑测试确认通过**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: PASS（含原有 87 项）。

- [ ] **Step 5: 提交**

```bash
git add src-tauri/src/llm.rs src-tauri/src/lib.rs
git commit -m "feat: Rust 按模型类型分流并支持测试连接"
```

---

### Task 7: 设置页模型草稿逻辑

**Files:**
- Create: `src/windows/settings/llm-model.ts`
- Create: `src/windows/settings/llm-model.test.ts`

**Interfaces:**
- Consumes: `LlmModelConfig`、`createModel`、默认值。
- Produces:
  - `ModelDraft { id, name, type, baseUrl, model, temperature, maxTokens }`
  - `createDraft(type, id)`
  - `draftOf(model)`
  - `withType(draft, type)`
  - `draftToModel(draft)`
  - `validateDraft(draft) -> string | null`
  - `upsertModel(models, model)`
  - `removeModel(models, id)`
  - `nextActiveId(models, activeId)`

- [ ] **Step 1: 写失败测试**

```ts
import { describe, expect, it } from 'vitest'
import { createDraft, draftOf, draftToModel, nextActiveId, removeModel, upsertModel, validateDraft, withType } from './llm-model'
import { createModel } from '../../services/llm/models'

it('新建草稿带默认值', () => {
  expect(createDraft('openai', 'id-1')).toMatchObject({
    id: 'id-1', type: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1',
  })
})

it('切换类型保留 id 与名字，重置地址', () => {
  const next = withType(createDraft('openai', 'id-1'), 'shijiang')
  expect(next).toMatchObject({ id: 'id-1', type: 'shijiang', baseUrl: 'http://127.0.0.1:7863' })
})

it('校验名称、地址与 OpenAI 模型名', () => {
  expect(validateDraft({ ...createDraft('openai', 'a'), name: ' ' })).toMatch(/名字/)
  expect(validateDraft({ ...createDraft('openai', 'a'), baseUrl: 'ftp://x' })).toMatch(/http/)
  expect(validateDraft({ ...createDraft('openai', 'a'), model: '' })).toMatch(/模型名/)
  expect(validateDraft(createDraft('openai', 'a'))).toBeNull()
})

it('编辑替换、删除与 active 回退', () => {
  const a = createModel('openai', 'a')
  const b = createModel('openai', 'b')
  expect(upsertModel([a], b).map((m) => m.id)).toEqual(['a', 'b'])
  expect(upsertModel([a, b], { ...a, name: 'A2' })[0].name).toBe('A2')
  expect(removeModel([a, b], 'a').map((m) => m.id)).toEqual(['b'])
  expect(nextActiveId([a, b], 'a')).toBe('a')
  expect(nextActiveId([b], 'a')).toBe('b')
  expect(nextActiveId([], 'a')).toBeNull()
})

it('草稿转模型时夹数值', () => {
  const model = draftToModel({ ...createDraft('openai', 'a'), temperature: 9, maxTokens: 0 })
  expect(model).toMatchObject({ temperature: 2, maxTokens: 1 })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/windows/settings/llm-model.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现**

- `createDraft` 用 `createModel` 填默认值，再展开成扁平草稿。
- `draftOf` 把模型配置转草稿；诗酱没有的字段用默认值占位。
- `withType` 保留 `id` 与 `name`，其余按新类型重建。
- `validateDraft`：名称非空、地址 `http(s)://` 开头、OpenAI 模型名非空。
- `draftToModel`：按类型只输出该类型的字段，数值夹取。
- `upsertModel` 同 id 替换，否则追加；`removeModel` 过滤；`nextActiveId` 不在列表就落第一条，空列表 `null`。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test src/windows/settings/llm-model.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/llm-model.ts src/windows/settings/llm-model.test.ts
git commit -m "feat: 设置页模型草稿与列表操作"
```

---

### Task 8: 模型列表、编辑浮层与层级

**Files:**
- Create: `src/windows/settings/LlmModelEditor.vue`
- Modify: `src/windows/settings/LlmPane.vue`（整体替换）
- Modify: `src/windows/settings/SettingsPage.vue:66-119`（`.settings-root` / `.settings-nav` 定位）

**Interfaces:**
- Consumes: Task 1 的 `Settings['llm']`，Task 2 的密钥命令，Task 6 的 `llm_probe`，Task 7 的草稿/列表函数。
- Produces: 无导出 API；`LlmPane` 改为 `{ settings, apply: (patch: SettingsPatch) => Promise<void> }`，`SettingsPage` 用 `:apply="update"` 传入（与 `ThemePane` 的写法一致，保存失败才能 await 到）。

- [ ] **Step 1: 改层级**

`SettingsPage.vue`：

```css
.settings-root {
  position: relative;
}
.settings-nav {
  position: relative;
  z-index: 3;
}
```

模板里 `<LlmPane :settings="settings" :apply="update" />` 替换原来的 `@update="update"`。

`LlmPane` 的浮层用 `<Teleport to=".settings-root">`，背景层 `position: absolute; inset: 0; z-index: 2`，因此右侧内容在下、左侧导航在上。

- [ ] **Step 2: 写 `LlmModelEditor.vue`**

Props：

```ts
{
  model: LlmModelConfig | null
  keySaved: boolean
  submit: (model: LlmModelConfig, key: string, clearKey: boolean) => Promise<void>
  close: () => void
}
```

行为：

- `model` 为空时 `createDraft('openai', crypto.randomUUID())`，否则 `draftOf(model)`。
- 顶部横向 `DpRadio`：`openai` / `shijiang`，切换调用 `withType`。
- OpenAI 字段：名称、接口地址、模型名、温度、最大回复、API Key。
- 诗酱字段：名称、服务地址、访问码。
- 密钥留空 = 保持；「清除」置 `clearKey = true` 并清空输入；输入新值会取消清除。
- 保存：`validateDraft` 失败就地显示；成功 `await submit(draftToModel(draft), key, clearKey)` 后 `close()`。
- 背景 `@click.self="close"`；卡片内部不冒泡关闭。
- 样式用 `dp-input` / `dp-number` / `dp-btn` 与 `--dp-font-*`。

- [ ] **Step 3: 写 `LlmPane.vue`**

- 状态：`editor`、`keyStatus: Record<string, boolean>`、`armedDelete`、`testing`、`testMessage`、`actionMessage`。
- `onMounted` / 模型 id 变化时：对每条模型 `invoke<boolean>('llm_key_status', { modelId })`，失败按未设置。
- 「模型」区：列表行 + 「＋ 添加模型」。
  - 点击行：`await props.apply({ llm: { activeId: id } })`。
  - 「编辑」：打开浮层。
  - 「删除」：第一次 arm，第二次执行；删除使用中的模型后 `activeId = nextActiveId(剩余, null)`；`invoke('llm_clear_key', { modelId })` 尽力而为。
  - 行内显示类型标签、使用中、未设置密钥。
- 添加/编辑保存：
  ```ts
  async function submitModel(model, key, clearKey) {
    const models = upsertModel(props.settings.llm.models, model)
    const activeId = nextActiveId(models, props.settings.llm.activeId)
    await props.apply({ llm: { models, activeId } })
    if (clearKey) await invoke('llm_clear_key', { modelId: model.id })
    else if (key.trim()) await invoke('llm_set_key', { modelId: model.id, key: key.trim() })
    await refreshKeyStatus(models)
  }
  ```
  失败向上抛，编辑器留在原地显示。
- 「插件」区保留 `allowPlugins`。
- 切换使用中、删除失败时把原因写进 `actionMessage`，用 `dp-message error` 显示；不让异常静默消失。
- 「连接」区：测试使用中的模型，`invoke('llm_probe', { modelId })`；无模型或没密钥时禁用。
- 浮层在模板末尾，`<Teleport to=".settings-root">`。

- [ ] **Step 4: 类型检查与手工验收**

Run: `npx vue-tsc --noEmit`
Expected: PASS。

手工：

1. 列表最后一项是「＋ 添加模型」；添加后出现在末尾。
2. 切换类型时表单字段随之变化，名称保留。
3. 点行切换使用中；删除使用中后标记落到下一条。
4. 浮层盖住右侧内容，左侧导航仍可点；点导航切页签浮层消失；点浮层空白关闭。
5. 密钥保存后列表不再显示未设置；测试连接成功/失败都有文案。

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/LlmPane.vue src/windows/settings/LlmModelEditor.vue src/windows/settings/SettingsPage.vue
git commit -m "feat: 模型列表与编辑浮层"
```

---

### Task 9: 聊天插件会话字段与发送

**Files:**
- Modify: `plugins-src/chat/chat-core.js`
- Modify: `plugins-src/chat/useChat.js`
- Modify: `plugins-src/chat/test-helpers.js`
- Modify: `plugins-src/chat/useChat.assistants.test.js`
- Modify: `plugins-src/chat/useChat.send.test.js`
- Create: `plugins-src/chat/chat-core.test.js`

**Interfaces:**
- Consumes: `LlmModelInfo`（运行时对象，不 import 类型）。
- Produces:
  - `CONTEXT_OPTIONS = [0, 5, 10, 20, 40]`
  - `DEFAULT_CONTEXT_MESSAGES = 40`
  - `THINKING_LEVELS`
  - `newConversation(id, now, assistantId, options?)`
  - `updateConversationSettings(index, id, patch)`
  - `applyModelDefaults(index, models)`
  - `useChat` 暴露 `models`、`modelsError`、`currentModel()`、`currentThinking()`、`currentContext()`、`setModel()`、`setThinking()`、`setContext()`、`thinkingChoices()`、`contextChoices()`、`contextDisabled()`

- [ ] **Step 1: 写失败测试**

`chat-core.test.js`：

```js
import { describe, expect, it } from 'vitest'
import {
  applyModelDefaults,
  CONTEXT_OPTIONS,
  DEFAULT_CONTEXT_MESSAGES,
  errorText,
  loadConversations,
  newConversation,
  updateConversationSettings,
} from './chat-core.js'

const openai = {
  id: 'm1', name: 'OpenAI', type: 'openai', active: true,
  capabilities: { streaming: true, thinking: ['off', 'low', 'medium', 'high'], context: true, images: true },
}
const shijiang = {
  id: 'm2', name: '诗酱', type: 'shijiang', active: false,
  capabilities: { streaming: false, thinking: [], context: false, images: true },
}

it('会话缺字段时补默认值', () => {
  const [conv] = loadConversations([{ id: 'c', title: 't', createdAt: 1, updatedAt: 1 }])
  expect(conv).toMatchObject({ thinking: 'off', contextMessages: 40 })
})

it('newConversation 带模型选择', () => {
  expect(newConversation('c', 1, 'default', { modelId: 'm2', thinking: 'high', contextMessages: 10 }))
    .toMatchObject({ modelId: 'm2', thinking: 'high', contextMessages: 10 })
})

it('改模型设置不碰 updatedAt', () => {
  const index = [{ id: 'c', title: 't', createdAt: 1, updatedAt: 5, assistantId: 'default', thinking: 'off', contextMessages: 40 }]
  const next = updateConversationSettings(index, 'c', { modelId: 'm1' })
  expect(next[0]).toMatchObject({ modelId: 'm1', updatedAt: 5 })
})

it('删掉的模型回落到使用中，思考保留或清成 off', () => {
  const index = [{ id: 'c', title: 't', createdAt: 1, updatedAt: 1, modelId: 'gone', thinking: 'high', contextMessages: 40 }]
  const [fallback] = applyModelDefaults(index, [openai, shijiang])
  expect(fallback).toMatchObject({ modelId: 'm1', thinking: 'high' })

  const [shijiangConv] = applyModelDefaults(
    [{ ...index[0], modelId: 'm2' }],
    [openai, shijiang]
  )
  expect(shijiangConv).toMatchObject({ modelId: 'm2', thinking: 'off' })

  const [kept] = applyModelDefaults(index, [])
  expect(kept).toMatchObject({ modelId: 'gone', thinking: 'off', contextMessages: 40 })
})

it('上下文与思考常量', () => {
  expect(CONTEXT_OPTIONS).toEqual([0, 5, 10, 20, 40])
  expect(DEFAULT_CONTEXT_MESSAGES).toBe(40)
  expect(errorText('rate-limit')).toBe('请求次数用完了或太频繁，稍后再试')
})
```

`useChat.send.test.js` 增加：

```js
it('send 把模型、思考、上下文交给宿主', async () => {
  const ctx = makeCtx(['好'])
  const chat = useChat(ctx)
  await chat.init()
  chat.setModel('m2')
  chat.draft = '嗨'
  await chat.send()
  expect(ctx.llmRequests[0]).toMatchObject({ modelId: 'm2', contextMessages: 40 })
  expect(ctx.llmRequests[0].thinking).toBeUndefined()
})
```

`test-helpers.js` 增加 `listModels`（返回 `m1` OpenAI、`m2` 诗酱，`m1` 为 active）与 `llmRequests`，`chat` 仍把 `req.messages` 推进 `llmCalls`，同时把整个 `req` 推进 `llmRequests`。

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test plugins-src/chat`
Expected: FAIL，`newConversation` 不认 options、`applyModelDefaults` 不存在、`llmRequests` 为空。

- [ ] **Step 3: 实现 `chat-core.js`**

- `loadConversations` 每个项补 `thinking`（合法值，否则 `off`）与 `contextMessages`（合法选项，否则 40）；`modelId` 只接受非空字符串，不校验存在性。
- `newConversation` 第四参 `options = {}`，写入 `modelId` / `thinking` / `contextMessages`。
- `updateConversationSettings(index, id, patch)`：只接受这三个字段，返回新数组，不改 `updatedAt`。
- `applyModelDefaults(index, models)`：始终补 `thinking`（合法值，否则 `off`）与 `contextMessages`（合法选项，否则 40）；`models` 非空时，`modelId` 不在列表就用 `models.find(m => m.active) ?? models[0]`，思考不在该模型能力里时 `off`；`models` 为空时不动 `modelId`、思考回落 `off`。
- `ERROR_TEXT['rate-limit']` 改成 `请求次数用完了或太频繁，稍后再试`，同时覆盖 OpenAI 429 与诗酱每日额度。

- [ ] **Step 4: 实现 `useChat.js`**

- 状态加 `models: []`、`modelsError: ''`。
- `loadModels()`：只负责 `await ctx.services.llm.listModels()`，`Array.isArray` 校验后 `chat.models = list`、`chat.modelsError = ''`；失败 `chat.models = []`、`chat.modelsError = errorText(err?.code, err?.message)`；不要在 `loadModels` 里改 `chat.index`（`init` 还没赋值）。
- `init()` 在设置 `chat.index` 前调用 `loadModels()`，然后 `next = applyModelDefaults(next, chat.models)`，再赋 `chat.index`。
- `createConversation` / `removeConversation` / `migrateLegacy` 之后的新会话用 `{ modelId: activeModelId(), thinking: 'off', contextMessages: DEFAULT_CONTEXT_MESSAGES }`。
- 暴露 `currentModel()`、`currentThinking()`、`currentContext()`、`setModel(id)`、`setThinking(level)`、`setContext(n)`、`thinkingChoices()`、`contextChoices()`、`contextDisabled()`。
- `thinkingChoices()` 返回 `{ value, label }`：off 关、low 低、medium 中、high 高；只返回 `currentModel()?.capabilities.thinking` 里的档位，没有模型时只给 off。
- `contextChoices()` 返回 `{ value, label }`：0 不带历史、5 最近 5 条、10 最近 10 条、20 最近 20 条、40 全部。
- `contextDisabled()`：没有模型或 `capabilities.context === false` 时为 `true`。
- `send()` 的请求体加：
  ```js
  modelId: currentModel()?.id,
  thinking: currentThinking() === 'off' ? undefined : currentThinking(),
  contextMessages: currentContext(),
  ```
- 空回答且未停止/未失败时 `chat.hint = '模型没有返回文字'`。

- [ ] **Step 5: 跑测试确认通过**

Run: `pnpm test plugins-src/chat`
Expected: PASS。

- [ ] **Step 6: 提交**

```bash
git add plugins-src/chat/chat-core.js plugins-src/chat/chat-core.test.js plugins-src/chat/useChat.js plugins-src/chat/test-helpers.js plugins-src/chat/useChat.assistants.test.js plugins-src/chat/useChat.send.test.js
git commit -m "feat: 聊天会话记住模型、思考与上下文"
```

---

### Task 10: 聊天插件控件与构建产物

**Files:**
- Modify: `plugins-src/chat/ComposeBox.vue`
- Modify: `plugins-src/chat/index.js`（`STYLE` 追加 `.chat-llm-bar` 等）
- Modify: `plugins/com.desktoppet.chat/index.js`（构建产物）
- Modify: `plugins/com.desktoppet.chat/manifest.json`（构建产物）

**Interfaces:**
- Consumes: Task 9 的 `chat.models`、`currentModel()`、`currentThinking()`、`currentContext()`、`setModel()`、`setThinking()`、`setContext()`、`thinkingChoices()`、`contextDisabled()`。
- Produces: 无导出 API。

- [ ] **Step 1: 加控件**

`ComposeBox.vue` 在 `.chat-compose` 上方插入：

```vue
<div class="chat-llm-bar">
  <label>
    模型
    <select class="chat-llm-select" :value="chat.currentModel()?.id || ''" @change="chat.setModel($event.target.value)">
      <option v-if="chat.models.length === 0" value="">{{ chat.modelsError || '未配置模型' }}</option>
      <option v-for="m in chat.models" :key="m.id" :value="m.id">{{ m.name }}</option>
    </select>
  </label>
  <label>
    思考
    <select class="chat-llm-select" :value="chat.currentThinking()" :disabled="chat.thinkingChoices().length <= 1" @change="chat.setThinking($event.target.value)">
      <option v-for="t in chat.thinkingChoices()" :key="t.value" :value="t.value">{{ t.label }}</option>
    </select>
  </label>
  <label>
    上下文
    <select class="chat-llm-select" :value="String(chat.currentContext())" :disabled="chat.contextDisabled()" @change="chat.setContext(Number($event.target.value))">
      <option v-for="c in chat.contextChoices()" :key="c.value" :value="String(c.value)">{{ c.label }}</option>
    </select>
  </label>
</div>
```

`useChat` 暴露 `thinkingChoices()`（off/low/medium/high 的中文标签，按当前模型能力过滤）与 `contextChoices()`（不带历史 / 最近 5 条 / 10 条 / 20 条 / 全部）；标签常量放在 `chat-core.js`，`ComposeBox` 直接用 `chat.thinkingChoices()` / `chat.contextChoices()`。

- [ ] **Step 2: 加样式**

`plugins-src/chat/index.js` 的 `STYLE` 里追加：

```css
.chat-llm-bar {
  width: 100%; max-width: 640px; margin: 0 auto 6px; display: flex;
  align-items: center; gap: 10px; flex-wrap: wrap;
  font-size: var(--dp-font-xs); color: var(--dp-color-on-surface-variant);
}
.chat-llm-bar label { display: flex; align-items: center; gap: 4px; }
.chat-llm-select {
  height: 26px; max-width: 160px; border: 1px solid var(--dp-color-outline-variant);
  border-radius: 6px; background: transparent; color: inherit; font: inherit;
  font-size: var(--dp-font-xs); padding: 0 4px;
}
.chat-llm-select:disabled { opacity: 0.55; }
```

- [ ] **Step 3: 跑聊天插件测试**

Run: `pnpm test plugins-src/chat`
Expected: PASS。

- [ ] **Step 4: 构建并复制**

```bash
npx vite build --config plugins-src/chat/vite.config.js
cp plugins-src/chat/dist/index.js plugins/com.desktoppet.chat/index.js
cp plugins-src/chat/dist/manifest.json plugins/com.desktoppet.chat/manifest.json
```

Expected: `dist/index.js` 与 `dist/manifest.json` 存在，`plugins/com.desktoppet.chat/index.js` 与产物一致（`shasum` 相同）。

- [ ] **Step 5: 手工验收**

1. 打开聊天窗口，输入框上方出现模型/思考/上下文。
2. 切换模型后重开窗口，选择还在；换会话选择互不影响。
3. 选诗酱时思考与上下文禁用。
4. 未配置模型时显示错误文案，历史仍能看。
5. 发送时请求带 `modelId`、`thinking`、`contextMessages`。

- [ ] **Step 6: 提交**

```bash
git add plugins-src/chat/ComposeBox.vue plugins-src/chat/index.js plugins/com.desktoppet.chat/index.js plugins/com.desktoppet.chat/manifest.json
git commit -m "feat: 聊天插件模型、思考与上下文控件"
```

---

### Task 11: 插件文档与全量验证

**Files:**
- Modify: `docs/plugin-api.md:200-230`（`LlmService` 段落）
- Modify: `docs/plugin-guide.md:325-345`（LLM 示例）

**Interfaces:**
- Consumes: 最终 `plugin-api.ts` 与 `docs/*.md` 的路径约束。
- Produces: 文档。

- [ ] **Step 1: 更新 `docs/plugin-api.md`**

- `LlmService` 表加 `listModels`。
- 贴出 `LlmModelInfo`、`LlmRequest` 新字段；`content` 一并改成 `string | LlmContentPart[]`，与代码一致。
- 说明：
  - `modelId` 不传用使用中模型；不存在抛 `config`。
  - `thinking` 只对 OpenAI；`off` 不发；诗酱忽略。
  - `contextMessages` 只对 OpenAI；0 = 只发最后一条；诗酱忽略。
  - 诗酱只发最后一条 user、只取第一张 data URL 图、整段返回、`media` 丢弃。
  - `listModels` 不返回地址与密钥；总开关关闭时它也抛 `config`。
  - 错误表补上：`config` 还包括没有模型、`modelId` 不存在；`rate-limit` 也包括诗酱的每日额度用完。

- [ ] **Step 2: 更新 `docs/plugin-guide.md`**

把示例改成先 `const models = await card.services.llm.listModels()`，选一个 `modelId`，再把它和 `thinking` / `contextMessages` 传给 `chat()`；补一句诗酱的限制。

- [ ] **Step 3: 跑文档一致性测试**

Run: `pnpm test src/services/plugin-docs.test.ts`
Expected: PASS。

- [ ] **Step 4: 全量验证**

```bash
pnpm test
npx vue-tsc --noEmit
cargo test --manifest-path src-tauri/Cargo.toml
pnpm build
```

Expected: 全部通过；前端测试数比基线 392 多，Rust 测试数比基线 87 多。

- [ ] **Step 5: 提交**

```bash
git add docs/plugin-api.md docs/plugin-guide.md
git commit -m "docs: 多模型、思考等级与上下文 API"
```
