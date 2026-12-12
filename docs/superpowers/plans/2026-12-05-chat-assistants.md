# 聊天助理系统实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 聊天插件增加自定义助理（名称 + 图片头像 + 提示词，上限 20），会话按助理收纳、可切换，窗口内助理管理面板，附带修复侧栏无收起入口的 bug。

**Architecture:** 纯函数进 `chat-core.js`（宿主测试套件直接覆盖），store 扩展走 `useChat.js`（新增 store 级 vitest，假 ctx），UI 是 SidebarPanel 重组 + 新组件 AssistantPanel；样式只在 `index.js` 的 STYLE 增量。旧数据经 `loadConversations` 归一化归入默认助理，无独立迁移步骤。

**Tech Stack:** Vue 3 `<script setup>`、Vite lib 单文件、vitest。

**Spec:** `docs/superpowers/specs/2026-12-05-chat-assistants-design.md`

## Global Constraints

- 单文件 dist（blob import）、样式只能写 `index.js` 的 `STYLE`、颜色字号只用 `--dp-*`、`manifest.json` 不动。
- `ASSISTANT_LIMIT = 20`；会话上限 30 不变（全局共享，不按助理分）。
- 头像复用 `images.js` 的 `compressImage(file, log)`（长边 1280 JPEG）+ `ctx.services.files.save(blob, { ext: 'jpg' })`；面板内预览用本地 dataUrl，**保存时才落 files**。
- `buildRequest` 第四参 `systemPrompt = SYSTEM_PROMPT` 保留默认值；`loadConversations` 第二参可选——`src/services/plugin-chat.test.ts` 既有用例**零改动**。
- 宿主代码（`src/` 除测试新增用例外）不动。
- 行号引用「useChat.js:NNN」以当前 HEAD（`b4e8833`）为准，执行时如有偏移按语义定位。

## Review Focus

规格隐含、测试覆盖不到、最可能咬人的五类（每条钉了测试或冒烟项）：

1. **busy 中切助理会把新助理的提示词拼进旧助理的会话**——`switchAssistant` 必须在 `busy || loading` 时只关菜单不切换 → Task 2 store 测试 `切换在 busy 时被挡下` + 冒烟 4。
2. **孤儿 `assistantId`**（级联删除中途写失败/手改数据）隐身占额度——`loadConversations(raw, ids)` 必须把不在列表里的归回 `'default'` → Task 1 测试。
3. **删除助理不级联回收会话图片/头像文件**，200MB 配额被孤儿吃满——`removeAssistantById` 对每条会话 `files.remove` 图片、`storage.remove(conv:id)`、删头像 → Task 3 store 测试（files.remove / storage.remove 用 spy 断言）+ 冒烟 5。
4. **默认助理的编辑值丢失**（存储里没有 default 条目时被重置）——`loadAssistants` 以存储值为准、无则补 `DEFAULT_ASSISTANT` → Task 1 测试。
5. **新会话挂错助理集合**——`createConversation` 必须写当前助理 id；`migrateLegacy` 产出的会话不经归一化，init 落盘前必须补 `assistantId: 'default'` → Task 2 store 测试。

---

### Task 1: chat-core 助理纯函数 + 归一化扩展（TDD，宿主测试套件）

**Files:**
- Modify: `plugins-src/chat/chat-core.js`
- Test: `src/services/plugin-chat.test.ts`（文件末尾追加 describe）

**Interfaces:**
- Consumes: 既有 `SYSTEM_PROMPT`、会话系列。
- Produces（后续任务按名消费）：

```js
export const ASSISTANT_LIMIT = 20
export const DEFAULT_ASSISTANT_ID = 'default'
export const DEFAULT_ASSISTANT = { id: 'default', name: '默认助理', prompt: SYSTEM_PROMPT, avatar: null }
export function loadAssistants(raw)          // → 完整列表（default 强制头部）
export function findAssistant(list, id)      // → 项或 null
export function addAssistant(list, a, limit = ASSISTANT_LIMIT)  // 满 → null；否则追加尾部
export function updateAssistant(list, id, patch)  // name/prompt 空白不收；avatar 仅收字符串|null；patch.id 忽略
export function removeAssistant(list, id)    // default → 原样返回；否则 filter
export function loadConversations(raw, assistantIds = null)  // 第二参可选
export function newConversation(id, now, assistantId = 'default')  // 产物多 assistantId 字段
export function buildRequest(history, userMessage, dataUrls = {}, systemPrompt = SYSTEM_PROMPT)
```

归一化规则（测试即契约）：
- `loadAssistants(raw)`：非数组 → `[DEFAULT_ASSISTANT]`；逐项校验（id 非空字符串、name 非空字符串、prompt 是字符串，avatar 仅字符串才保留，重复 id 丢弃）→ default 条目存在就用存储值（同上校验）否则补 `DEFAULT_ASSISTANT` → default 头部 → 总数截到 `ASSISTANT_LIMIT`（default 必留）。
- `loadConversations`：`assistantId` 缺失或非非空字符串 → `'default'`；传了 `assistantIds` 数组且不在其中 → 归 `'default'`；不传则不校验。
- `buildRequest`：首条 system 消息的 content 用第四参替换。

- [ ] **Step 1: 写失败测试**——`src/services/plugin-chat.test.ts` 追加（import 块补 `ASSISTANT_LIMIT, DEFAULT_ASSISTANT, loadAssistants, findAssistant, addAssistant, updateAssistant, removeAssistant`）：

```ts
describe('助理', () => {
  it('loadAssistants 归一化：非法项丢弃、avatar 仅字符串、重复 id 去重', () => {
    const raw = [
      { id: 'a', name: '写手', prompt: '你是写手', avatar: 'a.jpg' },
      { id: 'a', name: '重复', prompt: 'x' },
      { id: '', name: '无id', prompt: 'x' },
      { id: 'b', name: '坏头像', prompt: 'x', avatar: 42 },
      'oops',
    ]
    const list = loadAssistants(raw)
    expect(list[0].id).toBe('default')
    expect(list.map((a) => a.id)).toEqual(['default', 'a', 'b'])
    expect(list.find((a) => a.id === 'b').avatar).toBeUndefined()
  })

  it('loadAssistants：存储里的 default 条目以存储值为准，没有则补 DEFAULT_ASSISTANT', () => {
    const edited = loadAssistants([{ id: 'default', name: '小助手', prompt: '自定义' }])
    expect(edited[0]).toEqual({ id: 'default', name: '小助手', prompt: '自定义', avatar: null })
    expect(loadAssistants(null)[0]).toEqual(DEFAULT_ASSISTANT)
  })

  it('loadAssistants：总数截到 ASSISTANT_LIMIT 且 default 必留', () => {
    const raw = Array.from({ length: ASSISTANT_LIMIT + 2 }, (_, i) => ({
      id: `a${i}`, name: `n${i}`, prompt: 'p',
    }))
    const list = loadAssistants(raw)
    expect(list).toHaveLength(ASSISTANT_LIMIT)
    expect(list[0].id).toBe('default')
    expect(list.some((a) => a.id === `a${ASSISTANT_LIMIT + 1}`)).toBe(false)
  })

  it('addAssistant 满返回 null，否则追加尾部', () => {
    const full = loadAssistants(
      Array.from({ length: ASSISTANT_LIMIT - 1 }, (_, i) => ({ id: `a${i}`, name: `n${i}`, prompt: 'p' }))
    )
    expect(addAssistant(full, { id: 'x', name: 'n', prompt: 'p' })).toBeNull()
    const next = addAssistant(loadAssistants([]), { id: 'x', name: 'n', prompt: 'p' })
    expect(next[next.length - 1].id).toBe('x')
  })

  it('updateAssistant：空白不收、avatar 可设 null、id 忽略', () => {
    const list = loadAssistants([{ id: 'a', name: '旧名', prompt: '旧词', avatar: 'old.jpg' }])
    const next = updateAssistant(list, 'a', { id: 'zzz', name: '  ', prompt: '新词', avatar: null })
    expect(next.find((a) => a.id === 'a')).toEqual({ id: 'a', name: '旧名', prompt: '新词', avatar: null })
  })

  it('removeAssistant：default 不可删', () => {
    const list = loadAssistants([{ id: 'a', name: 'n', prompt: 'p' }])
    expect(removeAssistant(list, 'default').map((a) => a.id)).toEqual(['default', 'a'])
    expect(removeAssistant(list, 'a').map((a) => a.id)).toEqual(['default'])
  })

  it('loadConversations：缺 assistantId 补 default；传列表时孤儿归 default', () => {
    const raw = [
      { id: 'c1', title: 't', createdAt: 1, updatedAt: 1 },
      { id: 'c2', title: 't', createdAt: 2, updatedAt: 2, assistantId: 'gone' },
    ]
    const convs = loadConversations(raw, ['a1'])
    expect(convs.every((c) => c.assistantId === 'default')).toBe(true)
    const kept = loadConversations(raw, ['a1', 'gone']).find((c) => c.id === 'c2')
    expect(kept.assistantId).toBe('gone')
  })

  it('newConversation 带助理 id；buildRequest 用自定义提示词', () => {
    expect(newConversation('c', 1, 'a1').assistantId).toBe('a1')
    const req = buildRequest([], msg('user', 'hi'), {}, '你是测试助理')
    expect(req[0]).toEqual({ role: 'system', content: '你是测试助理' })
  })
})
```

- [ ] **Step 2: 运行确认失败**——Run: `npx vitest run src/services/plugin-chat.test.ts`，Expected: FAIL（`loadAssistants is not a function` 等）。
- [ ] **Step 3: 实现上述导出**——追加在 `chat-core.js` 的会话索引区块之后；`loadConversations` 的解构加 `assistantId`、`newConversation`/`buildRequest` 按签名改；每个函数带一行注释说明语义。
- [ ] **Step 4: 运行确认通过**——同 Step 2，Expected: PASS（既有 52+ 用例零改动全绿）。
- [ ] **Step 5: Commit**——`git add plugins-src/chat/chat-core.js src/services/plugin-chat.test.ts && git commit -m "feat: 助理纯函数（归一化/增删改查）与 buildRequest 自定义提示词"`

---

### Task 2: store 接入助理——切换语义、init、send 提示词（TDD，store 测试）

**Files:**
- Create: `plugins-src/chat/test-helpers.js`
- Create: `plugins-src/chat/useChat.assistants.test.js`
- Modify: `plugins-src/chat/useChat.js`
- Modify: `plugins-src/chat/useChat.send.test.js`（makeCtx 换用 test-helpers）

**Interfaces:**
- Consumes: Task 1 全部导出；`images.js` 无关。
- Produces（Task 3/4/5 消费）：

```js
// store 新增 state
assistants: []              // loadAssistants 的产物（含 default）
currentAssistantId: 'default'
assistantPanelOpen: false
assistantMenuOpen: false
// store 新增方法
currentAssistant()          // findAssistant(assistants, currentAssistantId) ?? DEFAULT_ASSISTANT
switchAssistant(id)         // busy||loading → 只关菜单；否则见测试
toggleAssistantMenu()       // 菜单开/关
openAssistantPanel() / closeAssistantPanel()
// chat-core 新消费：loadConversations(raw, ids)、newConversation(id, now, assistantId)
```

- [ ] **Step 1: 建 `test-helpers.js`**——把 `useChat.send.test.js` 里的 `makeCtx(chunks, gate)` 移进来并增强后 `export`：storage 的 `set/remove` 与 files 的 `remove` 各自记录调用（`ctx.savedKeys.push(key)`、`ctx.removedKeys.push(key)`、`ctx.removedFiles.push(name)`）；`llm.chat` 把每次收到的 `messages` push 进 `ctx.llmCalls`。`useChat.send.test.js` 改为 import，其余不动。
- [ ] **Step 2: 写失败测试**（`useChat.assistants.test.js`）：

```js
import { beforeEach, describe, expect, it } from 'vitest'
import { useChat } from './useChat.js'
import { makeCtx } from './test-helpers.js'

describe('助理 store', () => {
  it('init 装载助理并按最近会话恢复选中的助理', async () => {
    const ctx = makeCtx([])
    await ctx.services.storage.set('assistants', [{ id: 'a1', name: '写手', prompt: '你是写手' }])
    await ctx.services.storage.set('conversations', [
      { id: 'c1', title: 't', createdAt: 1, updatedAt: 5, assistantId: 'a1' },
    ])
    const chat = useChat(ctx)
    await chat.init()
    expect(chat.assistants.map((a) => a.id)).toEqual(['default', 'a1'])
    expect(chat.currentAssistantId).toBe('a1')
    expect(chat.currentAssistant().name).toBe('写手')
  })

  it('切换到无会话的助理：自动新建空会话并挂到该助理', async () => {
    const chat = useChat(makeCtx([]))
    await chat.init()
    chat.assistants.push({ id: 'a1', name: '写手', prompt: '你是写手', avatar: null })
    chat.switchAssistant('a1')
    expect(chat.currentAssistantId).toBe('a1')
    expect(chat.assistantMenuOpen).toBe(false)
    const created = chat.index.find((c) => c.assistantId === 'a1')
    expect(created).toBeTruthy()
    expect(chat.currentId).toBe(created.id)
    expect(chat.history).toEqual([])
  })

  it('busy 时切助理被挡下（防提示词串进旧会话）', async () => {
    const chat = useChat(makeCtx([]))
    await chat.init()
    chat.assistants.push({ id: 'a1', name: '写手', prompt: 'p', avatar: null })
    chat.busy = true
    chat.assistantMenuOpen = true
    chat.switchAssistant('a1')
    expect(chat.assistantMenuOpen).toBe(false)
    expect(chat.currentAssistantId).toBe('default')
  })

  it('createConversation 挂当前助理；migrateLegacy 迁出的会话挂 default', async () => {
    const ctx = makeCtx([])
    await ctx.services.storage.set('history', [{ role: 'user', content: '旧消息' }])
    const chat = useChat(ctx)
    await chat.init()
    expect(chat.index[0].assistantId).toBe('default')
    chat.assistants.push({ id: 'a1', name: '写手', prompt: 'p', avatar: null })
    chat.currentAssistantId = 'a1'
    chat.createConversation()
    expect(chat.index[0].assistantId).toBe('a1')
  })

  it('send 用当前助理的提示词', async () => {
    const ctx = makeCtx(['好'])
    const chat = useChat(ctx)
    await chat.init()
    chat.assistants.push({ id: 'a1', name: '写手', prompt: '你是写手', avatar: null })
    chat.switchAssistant('a1')
    chat.draft = '嗨'
    await chat.send()
    expect(ctx.llmCalls[0][0]).toEqual({ role: 'system', content: '你是写手' })
  })
})
```

- [ ] **Step 3: 运行确认失败**——Run: `npx vitest run plugins-src/chat/useChat.assistants.test.js`，Expected: FAIL（state 字段不存在、切换行为缺失）。
- [ ] **Step 4: 实现**——按 Interfaces 改 `useChat.js`：state 加四字段；`init()` 先读 assistants（`loadAssistants`）再读 conversations（`loadConversations(rawIndex, id列表)`），`migrated.conversation` 加 `assistantId: 'default'` 再落盘；`currentAssistantId = findConversation(chat.index, chat.currentId)?.assistantId ?? 'default'`（跟随选中会话）；`currentAssistant()` = `findAssistant(chat.assistants, chat.currentAssistantId) ?? DEFAULT_ASSISTANT`；`createConversation()` 用 `newConversation(nextId(), Date.now(), chat.currentAssistantId)`；`send()` 的 `buildRequest` 传 `chat.currentAssistant().prompt`；`switchAssistant(id)`：先 `chat.assistantMenuOpen = false`，`busy||loading` 时直接返回，否则 `currentAssistantId = id`，`currentId` 取 `chat.index.find(c => c.assistantId === id)?.id`，没有则走新建（新建会话挂 `id`、`history=[]`、`tail=null`、persistIndex、写 `conv:` 键），`readFailed = false`，`void loadCurrent()`。
- [ ] **Step 5: 运行确认通过 + 全量**——`npx vitest run`，Expected: 全绿（send 测试随 test-helpers 迁移仍绿）。
- [ ] **Step 6: Commit**——`git commit -m "feat: store 接入助理：切换语义、init 恢复、send 用助理提示词"`

---

### Task 3: 助理 CRUD 与级联删除（TDD，store 测试）

**Files:**
- Modify: `plugins-src/chat/useChat.assistants.test.js`（追加）
- Modify: `plugins-src/chat/useChat.js`

**Interfaces:**
- Consumes: Task 1/2 产物；`images.js` 的 `compressImage`/`blobToDataUrl`。
- Produces（Task 5 消费）：

```js
saveAssistant(patch, avatarFile)   // patch { id?, name, prompt }；avatarFile 可空
removeAssistantById(id)            // default 不动；级联删会话与文件
```

- [ ] **Step 1: 写失败测试**：
  - `新建助理落 files 与 assistants 键`——`saveAssistant({ name: '写手', prompt: 'p' }, fakeFile)` 后：`chat.assistants` 尾部多一条（id 非空、avatar 是 files.save 返回的 name）；`ctx.services.files.save` 被调用过；storage `assistants` 键含 default + 新条目。
  - `编辑默认助理写回 assistants 键`——`saveAssistant({ id: 'default', name: '小助手', prompt: '新词' })` 后 `currentAssistant().name === '小助手'`，storage `assistants` 键里 default 条目 name 为 `'小助手'`。
  - `助理满 20 挡新建`——预塞 19 条后 saveAssistant 新建返回 false 且有提示（文案：`'助理太多了，删掉一些再新建'`，放 `chat.notice`）。
  - `换头像回收旧文件`——先给助理 A 设 avatar `'old.jpg'`，再 `saveAssistant({ id: 'a', ... }, newFile)`，断言 `files.remove` 收到 `'old.jpg'`。
  - `删除助理级联回收`——建助理 a1 + 两条会话（其中一条 history 里带 images `['pic1.jpg']`），`removeAssistantById('a1')` 后：index 无 a1 会话、storage 无对应 `conv:` 键、`files.remove` 被调用的参数含 `'pic1.jpg'` 和头像文件名；`currentAssistantId` 若原为 a1 则回到 `'default'`；对 `'default'` 调用则一切不变。（makeCtx 的 files.remove / storage.remove 需可断言——test-helpers 里记录调用参数，如 `ctx.removedFiles = []`、`ctx.removedKeys = []`。）
- [ ] **Step 2: 运行确认失败**——Expected: FAIL。
- [ ] **Step 3: 实现**——`saveAssistant` 返回 boolean：名称 trim 空白 → 直接返回 false 不提示（面板自己拦）；新建时 `addAssistant` 满 → `chat.notice = '助理太多了，删掉一些再新建'` 返回 false；`avatarFile` 存在 → `compressImage(file, ctx.log)` → `files.save(blob, { ext: 'jpg' })` → avatar 取返回 name；旧 avatar 与新不同 → `files.remove(旧)`；成功后 `persistAssistants()`（`storage.set('assistants', chat.assistants)`，失败走 `storageErrorText` 进 notice）、关面板、返回 true。`removeAssistantById`：`id === 'default'` 直接 return；按 Review Focus 3 的顺序级联；`armedId` 复用键 `assist:${id}` 由组件传入，store 内只清 `armedId = ''`。
- [ ] **Step 4: 运行确认通过 + 全量**——`npx vitest run`，Expected: 全绿。
- [ ] **Step 5: Commit**——`git commit -m "feat: 助理 CRUD（头像上传/旧文件回收/级联删除会话）"`

---

### Task 4: STYLE 增量 + SidebarPanel 重组（切换下拉、收起修复、过滤）

**Files:**
- Modify: `plugins-src/chat/index.js`（STYLE 增量）
- Modify: `plugins-src/chat/SidebarPanel.vue`
- Modify: `plugins-src/chat/ChatWindow.vue`（☰ 按钮改由 sideOpen 驱动）

**Interfaces:**
- Consumes: store 的 `assistants/currentAssistant()/currentAssistantId/switchAssistant/toggleAssistantMenu/assistantMenuOpen/closeSide/sideOpen/openAssistantPanel/index`；`chat-core` 的 `DEFAULT_ASSISTANT`。
- Produces: 无。

- [ ] **Step 1: STYLE 增量**——`.chat-side-head` 改两行（助理切换行 + 新对话行）；新增类：`.chat-assistant-btn`（含 20px 圆头像 img）、`.chat-assistant-menu`（绝对定位下拉，背景 `--dp-color-surface-container-high`，圆角、阴影）、`.chat-assistant-item`（头像+名+会话数）、`.chat-assistant-new`、`.chat-side-close`（×，样式对齐 `.chat-side-item-del` 但常显）；**删掉 `@media` 块里 `.chat-drawer { display: none }` 与 `.chat-side` 的覆盖层规则**——`.chat-side` 基础 `display: none`、`.chat-side.is-open { display: flex }` 在两个宽段统一生效，`.chat-drawer` 基础 `display: block`（是否可见交给模板的 `v-if`）；`.chat-main { padding-top: 40px }` 保留在窄段 media 里。宽段其余规则原样。
- [ ] **Step 2: SidebarPanel 模板重组**——头部第一行：助理按钮（头像或名字首字圆形占位 + 名字 + ▾，点击 `chat.toggleAssistantMenu()`）+ `.chat-side-close`（×，`chat.sideOpen = false`）；菜单 `v-if="chat.assistantMenuOpen"`：`v-for` 助理项（头像 `a.avatar ? chat.fileUrl(a.avatar) : null`，无头像用名字首字占位；名；`chat.index.filter(c => c.assistantId === a.id).length` 条），点击 `chat.switchAssistant(a.id)`；尾部「+ 新助理」→ `chat.closeAssistantMenu(); chat.openAssistantPanel()`。第二行保留 `+ 新对话` 按钮。列表 `v-for` 改为 `chat.index.filter(c => c.assistantId === chat.currentAssistantId)`。重命名/删除逻辑原样（作用在过滤后的行上）。
- [ ] **Step 3: ChatWindow 的 ☰ 改驱动**——抽屉按钮加 `v-if="!chat.sideOpen"`（侧栏开着时 ☰ 不渲染，× 在侧栏头部；两个宽段行为一致）。
- [ ] **Step 4: 构建验证**——Run: `npx vite build --config plugins-src/chat/vite.config.js`，Expected: 成功。
- [ ] **Step 5: Commit**——`git commit -m "feat: 侧栏按助理收纳（切换下拉/收起按钮/过滤）"`

---

### Task 5: AssistantPanel.vue + ChatWindow 挂载 + sideOpen 初始判定

**Files:**
- Create: `plugins-src/chat/AssistantPanel.vue`
- Modify: `plugins-src/chat/ChatWindow.vue`
- Modify: `plugins-src/chat/index.js`（STYLE 面板增量）

**Interfaces:**
- Consumes: store 的 `assistantPanelOpen/closeAssistantPanel/saveAssistant/removeAssistantById/armDelete/armedId/fileUrl/assistants`；`chat-core` 的 `checkImage`、`DEFAULT_ASSISTANT`；`images.js` 的 `compressImage`/`blobToDataUrl`；`useChat.js` 的 armed 键约定 `assist:${id}`。
- Produces: 无。

- [ ] **Step 1: STYLE 面板增量**——`.chat-assistant-panel`（fixed inset 0、z-index 10、半透明黑底，复用 lightbox 思路）、`.chat-assistant-card`（居中卡片，宽 min(480px, 92%)，背景 `--dp-color-surface`）、列表行 / 编辑表单类（输入框对齐 `.chat-rename` 写法、textarea 多行）、48px 圆头像预览。
- [ ] **Step 2: AssistantPanel 实现**——`v-if="chat.assistantPanelOpen"`；点背景关（`chat.closeAssistantPanel()`）。列表态：每行头像 + 名 + 「编辑」；删除按钮两次点击：`:class="{ 'is-armed': chat.armedId === 'assist:' + a.id }"`，文字 armed 时 `确认删除？`，点击 `chat.armDelete('assist:' + a.id)`（确认动作由 store 的 armDelete→removeAssistantById 完成，组件不直接调 removeAssistantById）；default 行无删除。编辑态（`editingId`：'' 列表 / `'new'` 新建 / 助理 id）：头像预览（有 `avatarPreview` 用之，否则 `chat.fileUrl(a.avatar)`，否则首字占位）+ hidden file input（`accept="image/*"`，change 时 `checkImage(file, 0)` → `compressImage` → `blobToDataUrl` 存本地 `avatarPreview`/`avatarFile`，不落 files）+ 名称输入 + 提示词 textarea + 保存/取消；保存调 `chat.saveAssistant({ id: editingId === 'new' ? undefined : editingId, name: nameDraft, prompt: promptDraft }, avatarFile)`，成功（返回 true）才退回列表态；新建入口在助理已 20 时禁用（`chat.assistants.length >= 20`，AssistantPanel 不 import ASSISTANT_LIMIT，直接比 `20` 会漂移——从 chat-core import `ASSISTANT_LIMIT`）。组件内状态全用本地 ref，打开面板时重置。
- [ ] **Step 3: ChatWindow 挂载与初始判定**——模板加 `<AssistantPanel :chat="chat" />`（与 Lightbox 平级）；根元素加 `ref="shellEl"`；`onMounted` 里 `chat.sideOpen = shellEl.value.clientWidth >= 760`（一次性判定，无 resize 监听；放在 `chat.init()` 之前不动 App.vue）。`☰` 抽屉按钮改 `v-if="!chat.sideOpen"`。
- [ ] **Step 4: 构建验证**——Run: `npx vite build --config plugins-src/chat/vite.config.js`，Expected: 成功。
- [ ] **Step 5: Commit**——`git commit -m "feat: 助理管理面板与侧栏初始开合判定"`

---

### Task 6: 构建安装 + 全量验证

**Files:**
- Modify: `plugins/com.desktoppet.chat/index.js`、`plugins/com.desktoppet.chat/manifest.json`（构建产物覆盖）

- [ ] **Step 1: 构建并安装**——`npx vite build --config plugins-src/chat/vite.config.js && cp plugins-src/chat/dist/index.js plugins/com.desktoppet.chat/index.js && cp plugins-src/chat/dist/manifest.json plugins/com.desktoppet.chat/manifest.json`
- [ ] **Step 2: 全量测试**——Run: `npx vitest run`，Expected: 全绿（含 Task 1 宿主新用例与两个 store 测试文件）。
- [ ] **Step 3: 应用构建**——Run: `pnpm build`，Expected: 成功。
- [ ] **Step 4: 手动冒烟**

1. 开聊天窗口：侧栏头部显示「默认助理 ▾」，老会话全部在默认助理名下。
2. 新建两个助理（传头像图、填提示词）；各建会话聊一句；切助理只会看到各自的会话。
3. 切到无会话的助理：自动出现一个空会话，发送走该助理的提示词（人设生效）。
4. 正在流式回复时点切换：菜单关但助理不切，回复完成后可切。
5. 删除一个有图片会话的助理：两次点击确认；会话消失、应用重启后 storage/配额里无其图片（可用应用日志或再开图片对话验证）。
6. 编辑默认助理名称/提示词/头像：保存后立即生效；关窗重开仍是编辑后的值。
7. 窄窗口：侧栏 ☰ 打开、× 收起；宽窗口拖到窄：侧栏保持当前态，按钮可用。
8. 助理满 20：新助理入口禁用并提示。
9. 删除助理中途拔网/写失败不易复现——跳过，靠 Task 3 的孤儿归 default 测试兜底。

- [ ] **Step 5: Commit**——`git add plugins/com.desktoppet.chat && git commit -m "feat: 聊天助理系统构建产物"`
