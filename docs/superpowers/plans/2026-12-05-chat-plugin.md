# 聊天插件实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 加一个 `com.desktoppet.chat` 示例插件：面板卡片点击后打开独立窗口，用 `services.llm` 流式聊天。

**Architecture:** 单文件 ESM 插件（blob 加载，不能 import）。`mount` 按 `ctx.isExpanded` 分两态：面板态只画入口并 `requestExpand()`，窗口态画消息列表与输入区。历史存 `storage('history')`，请求走 `services.llm.chat()`。

**Tech Stack:** 原生 DOM + 内联 `<style>` 字符串；Vitest 直接 import 插件模块测纯函数。

**Spec:** `docs/superpowers/specs/2026-12-05-chat-plugin-design.md`

## Global Constraints

- 插件目录：`plugins/com.desktoppet.chat/`，`main` 为 `index.js`；文件里**不得出现任何 import**。
- 清单 id `com.desktoppet.chat`，卡片 id `chat`，尺寸 `small` 2×2 / `medium` 3×3，`window: { defaultWidth: 560, defaultHeight: 520, minWidth: 360, minHeight: 320 }`。
- 历史：storage 键 `history`，`HISTORY_LIMIT = 40`，裁剪后首条不得为 `assistant`。
- 文案逐字：入口「点击开始聊天」「在独立窗口里对话」；输入占位「说点什么…」；按钮「发送」「停止」「清空对话」；空历史「开始聊点什么吧」。
- 样式只用 `--dp-color-*` / `--dp-font-*` 变量，不写字面色值。
- `src/services/plugin-docs.test.ts` 要求 `plugins/*/manifest.json` 的每个 id 出现在 `docs/*.md`：加清单的同一次提交必须加文档行。

## Review Focus

- 关窗口时正在流式：请求必须停，否则继续计费（Task 2 的清理函数，只能手动验证）。
- 历史被裁剪后第一条是 `assistant` → OpenAI 兼容接口报错（Task 1 的 `trimHistory` 测试）。
- storage 里是坏数据（非数组、role 非法、content 不是字符串）→ 窗口不能白屏（Task 1 的 `loadHistory` 测试）。
- 连按 Enter → 两个请求并发、气泡互相穿插（Task 1 的 `canSend` 测试 + Task 2 的 busy 门闩）。
- 出错后输入框永久禁用、气泡永远停在「正在写…」→ 必须 `finally` 复位（Task 2 手动验证）。

---

### Task 1: 清单、入口卡片与纯逻辑

**Files:**
- Create: `plugins/com.desktoppet.chat/manifest.json`
- Create: `plugins/com.desktoppet.chat/index.js`
- Modify: `docs/plugin-guide.md:16-18`（示例列表加一行）
- Test: `src/services/plugin-chat.test.ts`

**Interfaces:**
- Produces: `HISTORY_LIMIT = 40`、`trimHistory(messages, limit = HISTORY_LIMIT) => Message[]`、`loadHistory(raw) => Message[]`、`canSend(draft, busy) => boolean`、`errorText(code) => string`；`Message = { role: 'system' | 'user' | 'assistant'; content: string }`；`activate(ctx)` 注册卡片 `chat`。

- [ ] **Step 1: 写失败测试**

`src/services/plugin-chat.test.ts`：

```ts
import { describe, it, expect } from 'vitest'
import {
  HISTORY_LIMIT,
  trimHistory,
  loadHistory,
  canSend,
  errorText,
} from '../../plugins/com.desktoppet.chat/index.js'

const msg = (role: string, content: string) => ({ role, content })

describe('trimHistory', () => {
  it('超过上限只留最近 40 条，且不改入参', () => {
    const long = Array.from({ length: 50 }, (_, i) =>
      msg(i % 2 === 0 ? 'user' : 'assistant', `m${i}`)
    )
    const kept = trimHistory(long)
    expect(kept).toHaveLength(HISTORY_LIMIT)
    expect(kept[kept.length - 1].content).toBe('m49')
    expect(long).toHaveLength(50)
  })

  it('裁剪后首条是 assistant 就丢掉它', () => {
    const list = [msg('user', 'a'), msg('assistant', 'b'), msg('user', 'c')]
    expect(trimHistory(list, 2)).toEqual([msg('user', 'c')])
  })
})

describe('loadHistory', () => {
  it('坏数据回落成空历史', () => {
    expect(loadHistory(null)).toEqual([])
    expect(loadHistory('oops')).toEqual([])
    expect(loadHistory({ a: 1 })).toEqual([])
  })

  it('丢掉 role 非法与 content 非字符串的项', () => {
    const raw = [
      msg('user', 'hi'),
      { role: 'robot', content: 'x' },
      { role: 'user', content: 42 },
      msg('assistant', 'yo'),
      null,
    ]
    expect(loadHistory(raw)).toEqual([msg('user', 'hi'), msg('assistant', 'yo')])
  })
})

describe('canSend', () => {
  it('空白与发送中都算不能发', () => {
    expect(canSend('', false)).toBe(false)
    expect(canSend('   ', false)).toBe(false)
    expect(canSend('hi', true)).toBe(false)
    expect(canSend('hi', false)).toBe(true)
  })
})

describe('errorText', () => {
  it('六种 code 都能给出可读提示', () => {
    expect(errorText('config')).toContain('设置')
    expect(errorText('auth')).toContain('Key')
    expect(errorText('rate-limit')).toContain('稍后再试')
    expect(errorText('network')).toContain('网络')
    expect(errorText('server')).toContain('模型服务')
    expect(errorText('aborted')).toContain('停止')
  })

  it('不认识的 code 也有兜底文案', () => {
    expect(errorText('weird').length).toBeGreaterThan(0)
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/services/plugin-chat.test.ts`
Expected: FAIL，模块解析失败（`plugins/com.desktoppet.chat/index.js` 不存在）。

- [ ] **Step 3: 写清单**

`plugins/com.desktoppet.chat/manifest.json`：

```json
{
  "id": "com.desktoppet.chat",
  "name": "聊天",
  "version": "0.1.0",
  "main": "index.js",
  "engines": { "pet": "^1.0.0" },
  "contributes": {
    "cards": [
      {
        "id": "chat",
        "title": "聊天",
        "defaultSize": "small",
        "sizes": [
          { "id": "small", "w": 2, "h": 2, "label": "小" },
          { "id": "medium", "w": 3, "h": 3, "label": "中" }
        ],
        "window": { "defaultWidth": 560, "defaultHeight": 520, "minWidth": 360, "minHeight": 320 }
      }
    ]
  }
}
```

- [ ] **Step 4: 写纯逻辑与入口卡片**

`plugins/com.desktoppet.chat/index.js` 顶层只允许常量与函数（测试会 import 这个模块，任何 `document`/`window` 访问都必须留在 `mount` 里）。

- `HISTORY_LIMIT = 40`
- `ROLES = ['system', 'user', 'assistant']`
- `trimHistory(messages, limit = HISTORY_LIMIT)`：`slice(-limit)` 后，若首条 `role === 'assistant'` 则 `slice(1)`；返回新数组。
- `loadHistory(raw)`：非数组返回 `[]`；逐项筛掉非对象、`role` 不在 `ROLES`、`content` 非字符串，然后返回 `trimHistory(kept)`。
- `canSend(draft, busy)`：`!busy && typeof draft === 'string' && draft.trim() !== ''`。
- `errorText(code)`：按规格那张表返回；`server` 之外都不带原始信息，未知 code 返回「出错了，稍后再试」。
- 入口卡片：`mount(el, ctx)` 里建一个 `div.chat-entry`，文案「点击开始聊天」「在独立窗口里对话」，`addEventListener('click', ...)` 调 `ctx.requestExpand({ title: '聊天' })`，`ok === false` 时把 `reason` 换成「这张卡不支持独立窗口」/「窗口开太多了，关掉几个再试」写进一行提示。`return () => el.replaceChildren()` 之类的清理。
- `activate(ctx)`：`ctx.registerCard('chat', chatCard)`。

- [ ] **Step 5: 补文档行**

`docs/plugin-guide.md` 的示例列表（第 16-18 行那三条之后）加：

```md
- [`plugins/com.desktoppet.chat/index.js`](../plugins/com.desktoppet.chat/index.js)：聊天，示范在独立卡片窗口里调用 `services.llm` 做流式对话。
```

- [ ] **Step 6: 跑测试与文档一致性**

Run: `pnpm test src/services/plugin-chat.test.ts src/services/plugin-docs.test.ts`
Expected: 两个文件都 PASS（文档测试会检查新 id 是否被 `docs/*.md` 提到）。

- [ ] **Step 7: 提交**

```bash
git add plugins/com.desktoppet.chat docs/plugin-guide.md src/services/plugin-chat.test.ts
git commit -m "feat(plugin): 聊天插件入口卡片与历史逻辑"
```

---

### Task 2: 窗口态与流式对话

**Files:**
- Modify: `plugins/com.desktoppet.chat/index.js`
- Test: `src/services/plugin-chat.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `trimHistory` / `loadHistory` / `canSend` / `errorText` / `HISTORY_LIMIT`。
- Produces: `SYSTEM_PROMPT`（固定一句中文系统提示）、`buildRequest(history, text) => Message[]`。

- [ ] **Step 1: 写失败测试**

追加到 `src/services/plugin-chat.test.ts`：

```ts
import { buildRequest, SYSTEM_PROMPT } from '../../plugins/com.desktoppet.chat/index.js'

describe('buildRequest', () => {
  it('系统提示在前，新用户消息在最后，且不改入参', () => {
    const history = [msg('user', '早'), msg('assistant', '早呀')]
    const messages = buildRequest(history, '在吗')
    expect(messages[0]).toEqual({ role: 'system', content: SYSTEM_PROMPT })
    expect(messages[messages.length - 1]).toEqual({ role: 'user', content: '在吗' })
    expect(messages).toHaveLength(4)
    expect(history).toHaveLength(2)
  })
})
```

注意：把这条 `import` 合并进文件顶部已有的那条 import，不要写第二个 import 语句。

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/services/plugin-chat.test.ts`
Expected: FAIL，`buildRequest` / `SYSTEM_PROMPT` 未导出。

- [ ] **Step 3: 实现 `buildRequest` 与 `SYSTEM_PROMPT`**

`SYSTEM_PROMPT = '你是一个简洁、直接的中文助手。回答尽量短，必要时才展开。'`；`buildRequest(history, text)` 返回 `[{ role: 'system', content: SYSTEM_PROMPT }, ...history, { role: 'user', content: text }]`（浅拷贝，不改 `history`）。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test src/services/plugin-chat.test.ts`
Expected: PASS。

- [ ] **Step 5: 实现窗口态**

`mount(el, ctx)` 里按 `ctx.isExpanded` 分支；窗口态 DOM 用 `div.chat-window` 包三块：`div.chat-log`（`overflow-y: auto`）、`div.chat-compose`（`textarea.chat-input` + `button.chat-send`）、`div.chat-foot`（`button.chat-clear` + `span.chat-count`）。

行为：

- 启动：`ctx.services.storage.get('history')` → `loadHistory` → 渲染每条气泡（`user` 靠右、`assistant` 靠左），末尾滚到底。
- `canSend(draft, busy)` 为假时发送按钮 `disabled`（同时监听 `input` 更新）；Enter（无 Shift）触发发送，Shift+Enter 走默认换行。
- 发送：把用户气泡追加到 DOM 与 `history`，置 `busy = true`（按钮文案改「停止」），新建一个 assistant 气泡并保留引用，`for await (const piece of ctx.services.llm.chat({ messages: buildRequest(history, text) }))` 逐段拼接；每段后滚到底。
- 停止：置 `stopRequested = true` 并 `break`（外层用标志判断是否补「（已停止）」），按钮文案复原。
- 错误：`catch` 里把 `errorText(err.code)` 写进那条 assistant 气泡；`finally` 里 `busy = false`、恢复按钮、落盘历史、`stopRequested = false`。
- 「清空对话」：清空 `history`、清空 `chat-log`、`storage.remove('history')`、条数归零。
- 每次状态变化后更新 `chat-count` 文案为 `${history.length} 条`。
- 历史为空时 `chat-log` 里显示一行「开始聊点什么吧」，发第一条后移除。
- 窗口态也要处理 `ctx.onResize`：消息区本来就 `flex: 1`，只需保证根元素 `height: 100%`，不需要按尺寸换版式。
- `mount` 返回的清理函数里：`stopRequested = true`（让进行中的循环退出）、移除 `click` / `keydown` / `input` 监听、`ctx.onResize` 的返回函数。

- [ ] **Step 6: 跑全量测试与构建**

Run: `pnpm test && pnpm build`
Expected: 测试全绿（46 个文件）、`vue-tsc` 通过。

- [ ] **Step 7: 手动验证**

Run: `pnpm tauri dev` → 设置 → 插件 → 从目录安装 → 选 `plugins/com.desktoppet.chat` → 面板里点「聊天」卡片。

- 窗口打开，输入「你好」回车，回复逐字出现。
- 发送中按钮变「停止」，点击后文字停住并看到「（已停止）」。
- 发送中直接关窗口：重新打开时历史停在已收到的部分，不再继续追加（说明清理函数把请求掐了）。
- 关掉窗口再打开，历史还在；点「清空对话」后消息与条数归零。
- 停掉 `settings.json` 里的 Key（或把 `llm.allowPlugins` 改 false 再重启）后发一条，看到「请先在 设置 → 模型 里配置接口地址与 Key」而不是「正在写…」卡死。

- [ ] **Step 8: 提交**

```bash
git add plugins/com.desktoppet.chat/index.js src/services/plugin-chat.test.ts
git commit -m "feat(plugin): 聊天窗口流式对话与停止"
```

---

### Task 3: 文档与全量收尾

**Files:**
- Modify: `docs/plugin-guide.md`（第 7 章「调用模型」段末补一句指路）

**Interfaces:**
- Consumes: 无代码接口。

- [ ] **Step 1: 补指路**

在 `docs/plugin-guide.md` 第 7 章「调用模型」那段末尾加一句：

```md
完整例子见 [`plugins/com.desktoppet.chat/index.js`](../plugins/com.desktoppet.chat/index.js)：它把对话历史存在实例存储里，用 `requestExpand()` 把聊天搬到独立窗口。
```

- [ ] **Step 2: 三个套件一起跑**

Run: `pnpm test && pnpm build && cargo test --manifest-path src-tauri/Cargo.toml`
Expected: 46 个测试文件全绿；构建通过；cargo 73+ 全绿。

- [ ] **Step 3: 提交**

```bash
git add docs/plugin-guide.md
git commit -m "docs: 聊天插件示例指路"
```
