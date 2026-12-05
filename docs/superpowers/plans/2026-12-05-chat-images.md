# 聊天插件：图片附件与多会话 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让聊天插件能发图片（模型仍只回文字），并把单条对话升级为可新建/切换/重命名/删除的多会话，布局向 ChatGPT 网页版靠。

**Architecture:** 插件仍是单文件 ESM（宿主用 blob import 只加载 `main` 一个文件），纯函数集中在文件上半部、DOM 在 `mountChat` 里。多会话用 storage 的 `conversations` 索引 + 每会话一个 `conv:<id>` 正文键；图片存插件文件目录，历史里只记文件名，发送前把字节转成 base64 的 content parts。宿主侧只动两处：`LlmMessage.content` 的类型、卡片窗口的 `dragDropEnabled`。

**Tech Stack:** 原生 DOM（无 Vue、无框架）、`ctx.services.files` / `ctx.services.storage` / `ctx.services.llm`、vitest。

**Spec:** `docs/superpowers/specs/2026-12-05-chat-images-design.md`

## Global Constraints

- `plugins/com.desktoppet.chat/index.js` **不得出现任何 import**，模块顶层不得访问 DOM——`src/services/plugin-chat.test.ts` 直接 import 它。
- 文本一律用 `textContent`，不拼 HTML 字符串。
- 颜色只用主题 token（`--dp-color-*`），**不写字面色值 fallback**（如 `var(--x, #b3261e)` 不允许）。
- 中文输入法保护不回归：`event.isComposing || event.keyCode === 229` 时不发送。
- 提交只写显式路径，禁止 `git add -A`：工作区里有与本案无关的未提交文件（`src-tauri/src/lifecycle.rs`、`src-tauri/tauri.conf.json`、`src/windows/CardWindow.vue`）和未跟踪文件（`repro.html`、两份旧 plan）。
- 不动 Rust，不动 `src/services/llm/transport.ts` 与 `index.ts`。Rust 侧 `llm_request` 只往 `{baseUrl}/chat/completions` 发，本次不碰。
- 图片绝不进 storage；请求里只能是 base64 data URL，不能是本地路径。

## Review Focus

1. **存储撞 1MB 总额**（约 30 个长会话后）：写入失败时必须提示「存储空间满了」并保留内存里的当前会话，不能静默丢历史。→ Task 3 测 `storageErrorText`，Task 5 接线。
2. **历史图把请求撑大**：多轮带图对话会把十几张图反复塞进请求。必须只带最近 3 条带图消息、最多 8 张。→ Task 4 测 `buildRequest` 的裁剪。
3. **旧 `history` 迁移**：同时存在旧 `history` 和已有的 `conversations` 时只能迁移一次，不能重复建会话或覆盖现有数据。→ Task 3 测 `migrateLegacy`。
4. **发送中切会话**：回答还没结束就切走，答案会写进别的会话。发送期间必须禁止切换、新建、删除。→ Task 5 实现并在手动验收里核对。
5. **删会话后图片变孤儿**：删了会话但文件还在，200MB 配额会被慢慢吃满。删除时必须收集该会话所有图片名并逐个 `files.remove`。→ Task 4 测 `imagesOfConversation`，Task 6 接线。

---

### Task 1: 拓宽 `LlmMessage.content`，允许 content parts

**Files:**
- Modify: `src/lib/plugin-api.ts:125-136`
- Test: `src/services/llm/openai.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type LlmContentPart =
    | { type: 'text'; text: string }
    | { type: 'image_url'; image_url: { url: string } }
  export interface LlmMessage {
    role: LlmRole
    content: string | LlmContentPart[]
  }
  ```
- 后续任务依赖：`buildRequest` 返回的消息里，带图那条的 `content` 是 `LlmContentPart[]`。

- [ ] **Step 1: 写会失败的测试**

在 `src/services/llm/openai.test.ts` 末尾追加（`toOpenAiBody` 与 `config` 已在该文件里可用；若没有 `config` 常量，用现成的那个）：

```ts
it('content 数组原样透传给模型服务', () => {
  const parts = [
    { type: 'image_url' as const, image_url: { url: 'data:image/jpeg;base64,AAA' } },
    { type: 'text' as const, text: '这是什么' },
  ]
  const body = toOpenAiBody({ messages: [{ role: 'user', content: parts }] }, config)
  const messages = body.messages as { content: unknown }[]
  expect(messages[0].content).toBe(parts)
})
```

- [ ] **Step 2: 跑构建确认是类型错误**

Run: `pnpm build`
Expected: FAIL，报 `content` 不能赋给 `string`（vitest 不做类型检查，所以用 `pnpm build` 的 `vue-tsc` 验）。

- [ ] **Step 3: 改类型**

在 `src/lib/plugin-api.ts` 里 `LlmMessage` 之上加 `LlmContentPart`，把 `content` 改成 `string | LlmContentPart[]`。`toOpenAiBody` 已经原样透传 `content`，**不要改**它。

- [ ] **Step 4: 验证**

Run: `pnpm test src/services/llm/openai.test.ts && pnpm build`
Expected: 测试全过、构建通过。

- [ ] **Step 5: 提交**

```bash
git add src/lib/plugin-api.ts src/services/llm/openai.test.ts
git commit -m "feat(llm): content 支持文本与图片分片"
```

---

### Task 2: 卡片窗口把系统拖放交回网页

**Files:**
- Modify: `src/services/card-windows.ts:88-97`

**Interfaces:**
- 无导出变化。影响：卡片窗口内的 DOM 能收到 `dragover` / `drop` 的原生文件。

- [ ] **Step 1: 加参数**

在 `new WebviewWindow(label, { … })` 的选项里加一行 `dragDropEnabled: false,`（Tauri v2 默认 `true` 会拦在系统层，网页拿不到文件；Windows 上这是 HTML5 拖放生效的前提）。

- [ ] **Step 2: 验证**

Run: `pnpm build && pnpm test`
Expected: 全过（该文件没有自动化测试，行为在 Task 6 的手动验收里核对）。

- [ ] **Step 3: 提交**

```bash
git add src/services/card-windows.ts
git commit -m "feat(card-window): 关闭系统拖放拦截，允许网页接收拖入文件"
```

---

### Task 3: 会话索引、迁移与存储错误的纯函数

**Files:**
- Modify: `plugins/com.desktoppet.chat/index.js`（常量区 + 新增「会话索引」小节）
- Test: `src/services/plugin-chat.test.ts`

**Interfaces:**
- Produces:
  ```js
  export const CONVERSATION_LIMIT = 30
  export function titleFromText(text)            // '' -> '新对话'；>16 字加 '…'
  export function newConversation(id, now)       // {id, title:'新对话', createdAt, updatedAt}
  export function loadConversations(raw)         // 脏数据过滤 + 按 updatedAt 倒序 + 截到 30
  export function findConversation(list, id)     // 找不到返回 null
  export function addConversation(list, conv, limit = CONVERSATION_LIMIT) // 满则 null
  export function renameConversation(list, id, title) // 空白标题保留原值
  export function removeConversation(list, id)
  export function touchConversation(list, id, now)    // 更新时间并挪到最前
  export function migrateLegacy(index, rawHistory, id, now) // 索引非空或历史无效则 null
  export function storageErrorText(err)          // 含 QUOTA_EXCEEDED -> '存储空间满了…'
  ```
- 迁移返回 `{ conversation, messages } | null`，`messages` 用已有的 `loadHistory` 清洗。

- [ ] **Step 1: 写失败的测试**

在 `src/services/plugin-chat.test.ts` 顶部 import 里补上新符号，然后为每个函数写一组 `it`，至少覆盖：

```ts
it('标题取前 16 字，空白给默认值', () => {
  expect(titleFromText('  这两张里哪个是柴犬？后面还有很多字  ')).toBe('这两张里哪个是柴犬？后面还有很多…')
  expect(titleFromText('   ')).toBe('新对话')
})

it('满 30 个时拒绝新建', () => {
  const list = Array.from({ length: 30 }, (_, i) => newConversation(`c${i}`, i))
  expect(addConversation(list, newConversation('new', 99))).toBeNull()
  expect(addConversation(list.slice(0, 29), newConversation('new', 99))).toHaveLength(30)
})

it('重命名空白时保留原名', () => {
  const list = [newConversation('a', 1)]
  expect(renameConversation(list, 'a', '  ')[0].title).toBe('新对话')
  expect(renameConversation(list, 'a', '柴犬照片')[0].title).toBe('柴犬照片')
})

it('索引非空时不再迁移旧历史', () => {
  const raw = [{ role: 'user', content: 'hi' }]
  expect(migrateLegacy([newConversation('a', 1)], raw, 'b', 2)).toBeNull()
})

it('旧历史迁移成一个标题为「以前的对话」的会话', () => {
  const out = migrateLegacy([], [{ role: 'user', content: '旧消息' }], 'b', 2)
  expect(out.conversation.title).toBe('以前的对话')
  expect(out.messages).toHaveLength(1)
})

it('QUOTA_EXCEEDED 说的是存储满了', () => {
  expect(storageErrorText(new Error('QUOTA_EXCEEDED: key conv:x 超过 262144 字节'))).toContain('存储空间满了')
  expect(storageErrorText(new Error('别的错'))).toContain('保存失败')
})
```

再补 `loadConversations` 的脏数据用例（缺 `id`、`updatedAt` 不是数字、超过 30 条被截断）与 `touchConversation` 的置顶用例。

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/services/plugin-chat.test.ts`
Expected: FAIL，报这些导出不存在。

- [ ] **Step 3: 实现**

在 `index.js` 常量区加 `CONVERSATION_LIMIT`，在 `pushMessage` 之后新开一节实现上面 10 个函数。要点：
- `titleFromText`：`text.trim().replace(/\s+/g, ' ')`，空则 `'新对话'`，超过 16 个字符取前 16 个再加 `'…'`（按 `Array.from` 计字符，避免把 emoji 劈开）。
- `loadConversations`：只留 `id`、`title` 是字符串且两个时间戳是有限数字的项，按 `updatedAt` 倒序，`slice(0, CONVERSATION_LIMIT)`。
- `migrateLegacy`：`index.length > 0` 或 `loadHistory(rawHistory).length === 0` 时返回 `null`；否则返回 `{ conversation: {id, title: '以前的对话', createdAt: now, updatedAt: now}, messages }`。
- `storageErrorText`：`String(err && err.message)` 含 `QUOTA_EXCEEDED` 时返回 `'存储空间满了，删掉一些旧会话再试'`，否则 `'保存失败，稍后再试'`。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test src/services/plugin-chat.test.ts`
Expected: PASS（原有用例也全过）。

- [ ] **Step 5: 提交**

```bash
git add plugins/com.desktoppet.chat/index.js src/services/plugin-chat.test.ts
git commit -m "feat(chat): 会话索引、迁移与存储错误文案"
```

---

### Task 4: 图片校验、content 组装与请求裁剪的纯函数

**Files:**
- Modify: `plugins/com.desktoppet.chat/index.js`
- Test: `src/services/plugin-chat.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `LlmContentPart` 形状（`{type:'image_url'|'text'}`）。
- Produces:
  ```js
  export const MAX_IMAGES = 4
  export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
  export const MAX_SEND_IMAGE_MESSAGES = 3
  export const MAX_SEND_IMAGES = 8
  export function checkImage(file, attachedCount)  // null | 'type' | 'size' | 'count'
  export function imageIssueText(reason)           // 四态中文文案
  export function buildContent(text, dataUrls)     // 无图 -> string
  export function buildRequest(history, userMessage, dataUrls = {}) // 含裁剪
  export function imagesOfConversation(messages)   // string[] 文件名
  export function countImages(messages)            // number
  export function canSend(draft, busy, attachmentCount = 0) // 有附件可无文字
  ```
- 消息形状（历史与入参都用它）：`{ role, content: string, images?: {name, mime}[] }`。
- **`buildRequest` 的入参从 `(history, text)` 改成 `(history, userMessage, dataUrls)`**，调用方与旧用例都要跟着改。

- [ ] **Step 1: 写失败的测试**

```ts
it('非图片类型、超过 10MB、超过 4 张各自报不同原因', () => {
  expect(checkImage({ type: 'application/pdf', size: 10 }, 0)).toBe('type')
  expect(checkImage({ type: 'image/png', size: 11 * 1024 * 1024 }, 0)).toBe('size')
  expect(checkImage({ type: 'image/png', size: 1024 }, 4)).toBe('count')
  expect(checkImage({ type: 'image/png', size: 1024 }, 3)).toBeNull()
})

it('没有图时 content 仍是字符串', () => {
  expect(buildContent('你好', {})).toBe('你好')
})

it('有图时图在前、文字在后', () => {
  expect(buildContent('这是什么', { a: 'data:image/jpeg;base64,AAA' })).toEqual([
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA' } },
    { type: 'text', text: '这是什么' },
  ])
})

it('纯图消息不带文字分片', () => {
  expect(buildContent('   ', { a: 'data:image/jpeg;base64,AAA' })).toEqual([
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA' } },
  ])
})

it('没有字节的旧图按纯文字发', () => {
  const history = [{ role: 'user', content: '看图', images: [{ name: 'x.jpg', mime: 'image/jpeg' }] }]
  const req = buildRequest(history, { role: 'user', content: '继续' }, {})
  expect(req[1]).toEqual({ role: 'user', content: '看图' })
})

it('只带最近 3 条带图消息', () => {
  const img = (i: number) => ({ role: 'user', content: `m${i}`, images: [{ name: `i${i}.jpg`, mime: 'image/jpeg' }] })
  const urls = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`i${i}.jpg`, 'data:x']))
  const history = [0, 1, 2, 3].map(img)
  const req = buildRequest(history, img(4), urls)
  const withImages = req.filter((m) => Array.isArray(m.content)).length
  expect(withImages).toBe(3)
})

it('一次最多 8 张图，最新的消息一定带图', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `g${i}.jpg`, mime: 'image/jpeg' }))
  const urls = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`g${i}.jpg`, 'data:x']))
  const history = [
    { role: 'user', content: 'a', images: many(4) },
    { role: 'user', content: 'b', images: many(4) },
  ]
  const req = buildRequest(history, { role: 'user', content: 'c', images: many(4) }, urls)
  const imageParts = req.flatMap((m) =>
    Array.isArray(m.content) ? m.content.filter((p) => p.type === 'image_url') : []
  )
  expect(imageParts).toHaveLength(8)
  expect(Array.isArray(req[req.length - 1].content)).toBe(true)
})

it('删会话时能列出所有图片名', () => {
  const messages = [{ role: 'user', content: 'a', images: [{ name: 'p.jpg', mime: 'image/jpeg' }] }]
  expect(imagesOfConversation(messages)).toEqual(['p.jpg'])
})

it('只有附件、没有文字时也能发', () => {
  expect(canSend('', false, 2)).toBe(true)
  expect(canSend('', false, 0)).toBe(false)
})
```

同时把旧的 `buildRequest(history, '文字')` 用例改成传 `{ role: 'user', content: '文字' }`。

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm test src/services/plugin-chat.test.ts`
Expected: FAIL，报新导出不存在 / `buildRequest` 断言不符。

- [ ] **Step 3: 实现**

- `checkImage`：按 `type` 是否以 `image/` 开头（且属于 png/jpeg/webp/gif）→ `size > MAX_IMAGE_BYTES` → `attachedCount >= MAX_IMAGES` 的顺序返回原因。
- `buildContent`：无 url 时返回字符串；有 url 时先铺 `image_url` 分片，再在文字非空时补 `text` 分片。
- `buildRequest`：从最新一条往回走，用 `msgBudget = MAX_SEND_IMAGE_MESSAGES`、`imageBudget = MAX_SEND_IMAGES` 两个计数器决定哪些消息带图、各带几张；**最新一条（`userMessage`）永远带**（它最多 4 张，不会超预算）。消息没有任何可用字节时不消耗 `msgBudget`。
- `loadHistory` 放宽：`content` 可以是字符串；`images` 若存在必须是 `{name, mime}` 字符串数组，否则整条消息的 `images` 丢掉但保留文字。
- `pushMessage`、`trimHistory` 不用改（只看 `role`）。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test src/services/plugin-chat.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add plugins/com.desktoppet.chat/index.js src/services/plugin-chat.test.ts
git commit -m "feat(chat): 图片校验与带图的请求组装"
```

---

### Task 5: 侧栏、会话切换与骨架布局

**Files:**
- Modify: `plugins/com.desktoppet.chat/index.js`（`STYLE` 与 `mountChat`）
- Modify: `plugins/com.desktoppet.chat/manifest.json`（窗口尺寸，本任务就改，方便手动验）
- Test: 无新增自动化测试（DOM 层没有 jsdom），靠 `pnpm test` 回归纯函数

**Interfaces:**
- Consumes: `loadConversations` / `newConversation` / `addConversation` / `renameConversation` / `removeConversation` / `touchConversation` / `migrateLegacy` / `storageErrorText`（Task 3）。
- Produces: `currentId`、`history`（消息数组）两个状态，Task 6 会往 `history` 里写带 `images` 的消息。

**布局（窗口 900×640，内容列 640 居中，侧栏 220）**

```
.chat-shell        display:flex; height:100%
.chat-side         220px; 右侧 1px 分隔线; 内部纵向 flex
.chat-side-head    「+ 新对话」按钮
.chat-side-list    flex:1; overflow-y:auto
.chat-side-item    padding 6px 10px; border-radius 8; 当前项加 .is-active
.chat-side-item-title  一行省略号
.chat-side-item-del    hover 时出现的 ×，默认 opacity:0
.chat-main         flex:1; 纵向 flex; padding 0 24px
.chat-log          居中列 max-width:640px; margin:0 auto; overflow-y:auto
.chat-compose      max-width:640px; margin:0 auto
.chat-foot         同上，左「删除对话」右统计
```

窄于 760px 时 `.chat-side` 加 `.is-collapsed`，用 `.chat-side.is-open` 覆盖显示；顶部出现 ☰。为省事可以只做 CSS 与一个 ☰ 按钮，不做滑动动画。

- [ ] **Step 1: 改清单窗口尺寸**

`plugins/com.desktoppet.chat/manifest.json` 的 `window` 改成 `{"defaultWidth": 900, "defaultHeight": 640, "minWidth": 480, "minHeight": 420}`。

- [ ] **Step 2: 实现侧栏与会话状态**

`mountChat` 里维护 `index`、`currentId`、`history`；启动顺序：
1. `storage.get('conversations')` → `loadConversations`。
2. 若为空：读旧 `history` → `migrateLegacy`；迁移成功则写 `conv:<id>`、写索引、删 `history`；失败（没有旧数据）就 `newConversation(crypto.randomUUID(), Date.now())` 建一个空会话并写索引。
3. 读 `conv:<currentId>` → `loadHistory` → 渲染。

会话操作：
- 新建：`addConversation` 返回 `null` 时把按钮置灰并显示「会话太多了，删掉一些再新建」；成功则切到新会话、清空日志。
- 切换：`busy` 时忽略；否则保存当前会话（其实每次发送后已保存）、读新会话、重渲染。
- 重命名：双击标题变 `<input>`，Enter/失焦保存，Esc 取消；保存走 `renameConversation`。
- 删除：点一次把按钮/×变「确认删除？」，3 秒内再点才执行；执行时 `removeConversation` → `storage.remove('conv:<id>')` → 切到列表第一条，没有就新建。
- 底部按钮文案从「清空对话」改为「删除对话」，走同一个删除流程。

派生的辅助函数（放在 `mountChat` 内，不进导出）：
```js
const renderIndex = () => { … }
const openConversation = (id) => { … }
const persistConversation = () => { … } // 写 conv:<id> + touchConversation + 写索引
```

`persistConversation` 的 `storage.set` 失败要 `catch` 并按 `storageErrorText(err)` 写进 `.chat-foot` 的提示位，**不要**抛到控制台了事。底部右侧统计用 `${history.length} 条 · 图 ${countImages(history)} 张`（`countImages` 来自 Task 4；本任务先只显示条数，Task 6 再补图数也可以）。

发送键此时用两参数形式 `canSend(input.value, busy)`；Task 6 会改成三参数。

- [ ] **Step 3: 回归测试与构建**

Run: `pnpm test && pnpm build`
Expected: 全过。

- [ ] **Step 4: 手动验收（`pnpm tauri dev`）**

- 面板点「聊天」→ 窗口 900×640，左侧有列表。
- 发两条消息 → 列表出现「…」标题；再点「+ 新对话」→ 列表两条，日志清空。
- 切回第一条 → 消息还在；双击标题改名 → 刷新（关窗重开）后仍是新名字。
- 删除当前会话 → 自动切到下一条；全删光 → 剩一个空会话。
- 窗口拖窄到 700px → 侧栏收起，☰ 能唤出。
- 发送中列表项与「+ 新对话」置灰。

- [ ] **Step 5: 提交**

```bash
git add plugins/com.desktoppet.chat/index.js plugins/com.desktoppet.chat/manifest.json
git commit -m "feat(chat): 侧栏会话列表与多会话切换"
```

---

### Task 6: 图片附件、压缩、发送与清理

**Files:**
- Modify: `plugins/com.desktoppet.chat/index.js`
- Test: `src/services/plugin-chat.test.ts` 只补 `imagesOfConversation` 之外的接线用例（若 Task 4 已覆盖则不重复）

**Interfaces:**
- Consumes: `checkImage` / `imageIssueText` / `buildContent` / `buildRequest` / `imagesOfConversation` / `MAX_IMAGES`（Task 4）；`ctx.services.files`（`save` / `url` / `remove`）；Task 5 的 `history`、`persistConversation`。
- Produces: 无新导出。

**状态**

```js
let attachments = []            // 待发：[{ name, mime, url, dataUrl }]
const dataUrls = new Map()      // name -> dataUrl，本窗口读到的字节
```

**入口**

- `+` 按钮触发隐藏的 `<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple>`；`change` 后 `input.value = ''` 以便再选同一张。
- `paste`：遍历 `event.clipboardData.files`，有图片就 `preventDefault` 并收下。
- `drop`：`dragover` 时 `preventDefault`，`drop` 时收 `event.dataTransfer.files`。

三条路径都进 `addFiles(fileList)`：`checkImage({type, size}, attachments.length)` 逐个校验，失败就写一行提示（`imageIssueText`）；通过则压缩后 `ctx.services.files.save(blob)`，把返回的 `name`/`url` 连同 `dataUrl` 存进 `attachments`，渲染附件条。

**压缩**：`createImageBitmap(file)` → canvas 缩到长边 ≤1280（不放大）→ `canvas.toBlob('image/jpeg', 0.85)`；透明铺白（先 `fillRect` 白底）。`createImageBitmap` 抛错时退回原文件直接 `save`。

**附件条**：`.chat-attach-strip` 内 `.chat-attach`（64×64 缩略图 + 右上角 ×）；没有附件时整条不渲染。`canSend(input.value, busy, attachments.length)` 控制发送键可用。

**大图**：`.chat-lightbox`（`position:fixed; inset:0`），点击任意 `.chat-thumb` 打开，Esc 或点遮罩关闭；Esc 监听挂在 `document` 上，清理时移除。

**发送**

```js
const text = input.value.trim()
const message = { role: 'user', content: text, images: attachments.map(({ name, mime }) => ({ name, mime })) }
const messages = buildRequest(history, message, Object.fromEntries(dataUrls))
```

其余流程沿用现有实现：先拼请求再 push、`stopRequested` 先判再拼、assistant 非空才入库、错误气泡不入库。新增：`attachments` 在发送**成功后**才清空（失败可重试）；发送前把 `attachments` 里每个 `dataUrl` 写进 `dataUrls`。

**恢复历史时预热字节**：`openConversation` 读到带图消息后，对本窗口缓存里没有的名字逐个 `fetch(ctx.services.files.url(name))` → `blob` → FileReader 转 dataUrl 存进 `dataUrls`；任何一个失败就把 `.chat-hint` 显示出来（「此前的图片仅供查看，继续追问时模型看不到它们。」）。整段包在 `try/catch` 里，失败不影响渲染。

**清理**：删除会话时，先 `imagesOfConversation(messages)` 拿到文件名，逐个 `ctx.services.files.remove(name).catch(() => {})`，再删 storage 键。

- [ ] **Step 1: 实现上述 DOM 与发送逻辑**

注意：`.chat-thumb`、`.chat-attach`、`.chat-hint` 这类新类名要同时加进 `STYLE`（颜色只用 token）。

- [ ] **Step 2: 回归**

Run: `pnpm test && pnpm build`
Expected: 全过。

- [ ] **Step 3: 手动验收（`pnpm tauri dev`，需要真实 Key）**

- 点 + 选两张图 → 输入卡上方出现两张缩略图，高度比无图时高约 74px。
- 从访达拖一张图进来 → 同样进入附件条（验证 Task 2 的 `dragDropEnabled`）。
- 截图后 `⌘V` → 进入附件条。
- 发「这两张里哪个是柴犬？」→ 模型正确描述图上内容，回复逐字流出。
- 点缩略图 → 大图；Esc 关闭。
- 关窗重开 → 会话、标题、消息、缩略图都在；追问一句，模型若仍能描述则说明 `fetch` 读回成功；若顶部出现提示行，说明走了降级，这是允许的结果。
- 发送中按停止 → 立即停，不多显示一段。
- 删掉这个会话 → 图片文件被清（可在 `~/Library/Application Support/com.qingyi.desktoppet/plugins/<pluginId>/…/files/` 下核对目录变空）。

- [ ] **Step 4: 提交**

```bash
git add plugins/com.desktoppet.chat/index.js
git commit -m "feat(chat): 图片附件、压缩与带图发送"
```

---

### Task 7: 文档同步与全量验证

**Files:**
- Modify: `docs/plugin-guide.md`（只在示例与实际行为矛盾时改）
- Modify: `docs/superpowers/specs/2026-12-05-chat-images-design.md`（若实现中偏离设计，回写）

- [ ] **Step 1: 核对文档**

读 `docs/plugin-guide.md` 里提到聊天插件的段落，确认示例仍然成立（单文件、`services.llm` 用法不变）。若有「单会话」之类的表述，改成多会话。

- [ ] **Step 2: 全量验证**

Run: `pnpm test && pnpm build && cargo test --manifest-path src-tauri/Cargo.toml`
Expected: 前端测试全过（文件数 ≥47）、构建通过、Rust 83 个通过（Rust 未改动）。

- [ ] **Step 3: 提交**

```bash
git add docs/plugin-guide.md docs/superpowers/specs/2026-12-05-chat-images-design.md
git commit -m "docs: 聊天插件图片与多会话说明"
```
