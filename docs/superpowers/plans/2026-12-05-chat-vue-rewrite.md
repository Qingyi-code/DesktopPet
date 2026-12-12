# 聊天插件 Vue 化实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `plugins/com.desktoppet.chat/index.js`（1325 行原生 DOM）按 `plugins-src/` 的 Vue 约定重写为低耦合组件，行为一个不减，构建产物直接替换旧插件。

**Architecture:** 纯逻辑 `chat-core.js`（从旧版原样搬）+ 浏览器 API 封装 `images.js` + 按挂载实例的组合式 store `useChat.js`，其上 8 个展示组件互相不 import、只通过 props 拿 store。宿主测试 `plugin-chat.test.ts` 改指新源文件后原样保留。

**Tech Stack:** Vue 3 `<script setup>`（root 依赖）、Vite lib 模式（`@vitejs/plugin-vue`）、vitest。

**Spec:** `docs/superpowers/specs/2026-12-05-chat-vue-rewrite-design.md`

## Global Constraints

- 宿主用 blob import 加载单文件 ESM：Vite lib 模式必须压成一个 `dist/index.js`，不能有 sibling chunk。`vite.config.js` 照抄 `plugins-src/_template/vite.config.js`（含 `process.env.NODE_ENV` define 与 `codeSplitting: false`），一字不改。
- **样式只能写在 `index.js` 的 `STYLE` 字符串里**；任何 `.vue` 文件里禁止出现 `<style>` 块。
- 颜色/字号只用 `--dp-*` 变量。
- 插件 id `com.desktoppet.chat`、卡片 id `chat`；`manifest.json` 从旧插件原样复制。
- 行为以旧版 `plugins/com.desktoppet.chat/index.js` 为准一个不减；`chat-core.js` 的函数是**原样搬**，不改实现、不改签名。
- 不改 `src/` 宿主代码——唯一例外是 `src/services/plugin-chat.test.ts:33` 的 import 路径。
- 旧版行号引用（如「旧 1079-1153」）均指 `plugins/com.desktoppet.chat/index.js`。
- 仓库无组件测试设施：组件任务的验证是构建通过 + Task 9 的手动冒烟清单，不虚构测试。

## Review Focus

规格隐含、但任务测试覆盖不到、最可能咬人的五类输入/条件（每条都有对应验证步骤钉住）：

1. **中文输入法按 Enter 上屏候选词不是发送**（`event.isComposing || event.keyCode === 229` 必须直接 return）→ ComposeBox keydown 守卫，Task 9 冒烟 4。
2. **发送中连按 Enter 不得并发第二个请求**（`locked()` + `canSend` 双守卫，`send` 入口第一行就拦）→ Task 3 send 步骤 + 冒烟 2。
3. **点停止：保留已收文字补「（已停止）」，且不入 history、不被当成模型输出再发出去** → Task 3 onSendClick/tail 步骤 + 冒烟 3。
4. **读会话失败必须锁住界面让用户重试，不能拿空历史覆盖存储** → Task 3 switchConversation/loadCurrent 步骤 + 冒烟 6。
5. **关窗必须停掉流式循环（否则继续花用户的钱）、删掉未发送的附件文件** → Task 3 dispose 步骤 + Task 9 冒烟 7。

---

### Task 1: chat-core.js 纯逻辑搬家 + 宿主测试改指

**Files:**
- Create: `plugins-src/chat/chat-core.js`
- Modify: `src/services/plugin-chat.test.ts:33`

**Interfaces:**
- Consumes: 无（自包含，零 import）。
- Produces: 旧版 1–293 行的**全部**导出，签名不变：`HISTORY_LIMIT`、`SYSTEM_PROMPT`、`trimHistory`、`loadHistory`、`pushMessage`、`shouldRestoreHistory`、`CONVERSATION_LIMIT`、`titleFromText`、`nextTitle`、`newConversation`、`loadConversations`、`findConversation`、`addConversation`、`renameConversation`、`removeConversation`、`setConversationFiles`、`touchConversation`、`migrateLegacy`、`storageErrorText`、`canSend`、`MAX_IMAGES`、`MAX_IMAGE_BYTES`、`MAX_SEND_IMAGE_MESSAGES`、`MAX_SEND_IMAGES`、`checkImage`、`imageIssueText`、`buildContent`、`buildRequest`、`imagesOfConversation`、`countImages`、`errorText`、`expandErrorText`，以及模块内私有的 `HISTORY_ROLES`、`TITLE_CHARS`、`DEFAULT_TITLE`、`LEGACY_TITLE`、`IMAGE_TITLE`、`IMAGE_PLACEHOLDER`、`messageOf`、`IMAGE_TYPES`、`ERROR_TEXT`。

- [ ] **Step 1: 把测试的 import 改指新位置**

`src/services/plugin-chat.test.ts` 第 33 行：

```ts
} from '../../plugins-src/chat/chat-core.js'
```

- [ ] **Step 2: 运行测试确认它失败**

Run: `npx vitest run src/services/plugin-chat.test.ts`
Expected: FAIL——找不到模块 `plugins-src/chat/chat-core.js`。

- [ ] **Step 3: 创建 `plugins-src/chat/chat-core.js`**

把旧版 1–293 行**逐字**复制进去（含全部注释），文件顶部加一行头注释：`// 聊天插件的纯逻辑：从旧版 plugins/com.desktoppet.chat/index.js 原样搬来，签名与实现都不改。` 不加任何 import/export 以外的内容。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run src/services/plugin-chat.test.ts`
Expected: PASS（464 行测试全绿，证明搬家无损）。

- [ ] **Step 5: Commit**

```bash
git add plugins-src/chat/chat-core.js src/services/plugin-chat.test.ts
git commit -m "refactor: 聊天纯逻辑搬入 plugins-src/chat/chat-core.js，宿主测试改指新源"
```

---

### Task 2: 插件骨架（manifest / vite.config / index.js / App 占位）

**Files:**
- Create: `plugins-src/chat/manifest.json`（旧插件 manifest 逐字复制）
- Create: `plugins-src/chat/vite.config.js`（`_template/vite.config.js` 逐字复制）
- Create: `plugins-src/chat/index.js`
- Create: `plugins-src/chat/App.vue`（占位）

**Interfaces:**
- Consumes: 无。
- Produces: `index.js` 导出 `activate(ctx)`，注册卡片 `'chat'`，mount 模式与 `plugins-src/weather/index.js:63-83` 完全一致（style + host div + `createApp(App, { ctx })` + 卸载函数）；`App.vue` 接收 prop `ctx: { type: Object, required: true }`。构建产物 `dist/index.js` + `dist/manifest.json`。

- [ ] **Step 1: 复制 manifest 与 vite.config**

`cp plugins/com.desktoppet.chat/manifest.json plugins-src/chat/manifest.json`、`cp plugins-src/_template/vite.config.js plugins-src/chat/vite.config.js`，都不改。

- [ ] **Step 2: 写 `plugins-src/chat/index.js`**

结构照 weather/index.js：`CARD_ID = 'chat'`；`STYLE` 取旧版 295–460 行**逐字**复制，并在最前面追加一条 `.chat-host { height: 100%; }`（Vue 挂载点的包装，旧版没有这层）；`chatCard.mount` 按 weather 的模式写（注释保留「createApp().mount() 会清空容器」那条）；`activate` 里 `ctx.log.info('聊天已激活')`。

- [ ] **Step 3: 写占位 `plugins-src/chat/App.vue`**

```vue
<script setup>
defineProps({ ctx: { type: Object, required: true } })
</script>

<template>
  <div class="chat-app"></div>
</template>
```

（后面任务替换；确认 props 通道先立起来。）

- [ ] **Step 4: 构建验证**

Run: `cd plugins-src/chat && npx vite build`
Expected: 成功，`dist/index.js` 与 `dist/manifest.json` 同时存在，且只有一个输出文件（无 sibling chunk）。

- [ ] **Step 5: Commit**

```bash
git add plugins-src/chat/manifest.json plugins-src/chat/vite.config.js plugins-src/chat/index.js plugins-src/chat/App.vue
git commit -m "feat: 聊天插件 Vue 骨架（样式迁移、lib 单文件构建）"
```

---

### Task 3: images.js + useChat store + App 接线

**Files:**
- Create: `plugins-src/chat/images.js`
- Create: `plugins-src/chat/useChat.js`
- Modify: `plugins-src/chat/App.vue`

**Interfaces:**
- Consumes: `chat-core.js` 全部导出（Task 1）。
- Produces:
  - `images.js`：`blobToDataUrl(blob) -> Promise<string>`（旧 705–711）；`compressImage(file, log) -> Promise<Blob>`（旧 713–736，`ctx.log` 改为参数 `log`，长边 1280、白底、`image/jpeg` 0.85、失败时 `log.warn` 后退回原图）。
  - `useChat.js`：`export const CURRENT_ARM = '__current__'`；`export function useChat(ctx)` 返回一个 `reactive` 对象（下称 store），字段如下。**按挂载实例**：所有可变状态闭在本次调用里，模块级只有常量与函数声明。

Store 状态字段（exact names）：

```js
{
  index: [],          // 会话索引（loadConversations 的产物）
  currentId: null,
  history: [],        // 当前会话消息
  draft: '',
  attachments: [],    // { name, mime, url, dataUrl }
  busy: false,
  loading: true,
  readFailed: false,
  tail: null,         // 流式/停止/错误气泡：{ kind: 'streaming'|'stopped'|'error', text }
  notice: '',         // foot 上的错误提示
  hint: '',           // 输入区上方的提示（旧 hintEl）
  sideOpen: false,    // 窄屏侧栏开关（旧 side.classList is-open）
  armedId: '',        // 待二次确认的删除键：会话 id 或 CURRENT_ARM
  renamingId: '',     // 正在重命名的会话 id
  lightboxSrc: '',    // '' = 关闭
  entryNote: '',      // 面板入口卡的失败原因
}
```

Store 方法（exact signatures，流程均照旧版对应行号实现，DOM 操作换成状态变更）：

```js
locked()                        // busy || loading || readFailed（旧 635）
init()                          // async；旧 1181-1223，含 migrateLegacy 与首建会话
openWindow()                    // ctx.requestExpand({ title: '聊天' })；entryNote 走 expandErrorText / '打开窗口失败'（旧 488-500）
createConversation()            // 旧 1053-1077（side 关闭 → sideOpen=false；input.focus 移除，由 ComposeBox 用 watch 做）
switchConversation(id)          // 旧 1036-1051 + loadCurrent（旧 1003-1034）：读失败 → readFailed=true 锁界面 + hint，重试恢复
removeConversation(id)          // 旧 931-965：删文件（索引 files ∪ 当前历史图名）、迁 currentId、空则新建
beginRename(id)                 // locked() 拦截；renamingId = id
commitRename(id, value)         // renameConversation + persistIndex；renamingId=''
cancelRename()                  // renamingId=''
armDelete(key)                  // 旧 879-898 改为 armedId + 单 timer（3s 复原）；armedId===key 时确认 → key===CURRENT_ARM ? removeConversation(currentId) : removeConversation(key)
disarm()                        // 清 timer、armedId=''
addFiles(files)                 // async；旧 775-798：checkImage → imageIssueText 进 hint；compressImage → files.save(blob,{ext:'jpg'}) → blobToDataUrl；dataUrls.set(name, dataUrl)
removeAttachment(name)          // 旧 753-760：attachments 过滤 + dataUrls.delete + files.remove
send()                          // async；旧 1079-1153，见下
onSendClick()                   // 旧 1155-1161：busy → stopRequested = true；否则 void send()
openLightbox(src)               // lightboxSrc = src
closeLightbox()                 // lightboxSrc = ''
toggleSide()                    // sideOpen 取反
closeSide()                     // sideOpen=false
fileUrl(name)                   // ctx.services.files.url(name)
dispose()                       // 旧 1290-1299 的逻辑部分：disposed=true、stopRequested=true、disarm()、逐个 files.remove 未发送附件、attachments=[]；DOM 监听器的摘除由组件 onBeforeUnmount 负责
```

`send()` 内部关键顺序（照旧 1079-1153，不可重排）：
1. `locked() || !canSend(draft, busy, attachments.length)` 拦截；
2. `attachments.forEach(item => dataUrls.set(item.name, item.dataUrl))` 后、把用户消息塞进历史**之前**用 `buildRequest(history, message, Object.fromEntries(dataUrls))` 拼请求；
3. `draft=''`、`attachments=[]`、`tail=null`、`hint=''`、`busy=true`；
4. 用户消息先 `pushMessage` 落 history、再 `nextTitle` 定标题、`persistConversation()`；
5. `tail = { kind: 'streaming', text: '' }`，流式循环里 `if (stopRequested) { stopped = true; break }` 先于拼接；每片 `tail = { kind: 'streaming', text: answer }`；
6. stopped → `tail = { kind: 'stopped', text: `${answer}（已停止）` }`（**不入 history**）；catch → `tail = { kind: 'error', text: errorText(err?.code, err?.message) }`；
7. finally：`busy=false`；仅 `!failed && answer !== ''` 时 `pushMessage` assistant 并 `persistConversation()`；`disposed` 时直接 return。
8. **决定（对旧版的微小偏差）**：下次 `send()` 开始时 `tail=null`——旧 DOM 版的停止/错误气泡会一直留到重渲染，Vue 版在用户再发消息时收起；其余时机（切会话/新建）同样清空。

内部私有（不暴露）：`dataUrls = new Map()`、`stopRequested`、`disposed`、`persistIndex()`（旧 833-838）、`persistConversation()`（旧 840-860：stale 图回收 + `setConversationFiles(touchConversation(...))` + 写 `conv:${id}`）、`prefillImages(messages)`（旧 801-823）、`loadCurrent()`（旧 1003-1034）、`nextId()` = `crypto.randomUUID()`。

- [ ] **Step 1: 写 `images.js`**

两个导出，实现照旧版对应行号；文件头注释说明「浏览器 API，不进单测」。

- [ ] **Step 2: 写 `useChat.js`**

按上面 Interfaces 逐个方法实现；每个方法的流程出处（旧行号）写在方法上方注释里。`import { reactive } from 'vue'`。

- [ ] **Step 3: App.vue 接线**

```vue
<script setup>
import { onBeforeUnmount } from 'vue'
import { useChat } from './useChat.js'
import EntryCard from './EntryCard.vue'
import ChatWindow from './ChatWindow.vue'

const props = defineProps({ ctx: { type: Object, required: true } })
const chat = useChat(props.ctx)
onBeforeUnmount(() => chat.dispose())
</script>

<template>
  <EntryCard v-if="!ctx.isExpanded" :chat="chat" />
  <ChatWindow v-else :chat="chat" />
</template>
```

`ctx.isExpanded` 在每次挂载里是定值（宿主销毁重建实例而不是换 prop），一次分流正确。`EntryCard.vue`/`ChatWindow.vue` 本任务先建空壳（只接 `chat` prop、渲染根 div，无内容），后续任务填充。

- [ ] **Step 4: 验证**

Run: `cd plugins-src/chat && npx vite build`
Expected: 成功（模块图完整、无语法错）。
Run: `npx vitest run`
Expected: 全绿（宿主测试不受影响）。

- [ ] **Step 5: Commit**

```bash
git add plugins-src/chat/images.js plugins-src/chat/useChat.js plugins-src/chat/App.vue plugins-src/chat/EntryCard.vue plugins-src/chat/ChatWindow.vue
git commit -m "feat: 聊天 useChat store（会话/发送/清理）与 App 分流"
```

---

### Task 4: EntryCard.vue

**Files:**
- Modify: `plugins-src/chat/EntryCard.vue`（填充 Task 3 的空壳）

**Interfaces:**
- Consumes: `chat` store prop——用 `chat.openWindow()`、`chat.entryNote`。
- Produces: 无。

- [ ] **Step 1: 实现模板**

对应旧 `mountEntry`（463-507）：根 `div.chat-entry`，整卡可点；子元素依次 `div.chat-entry-icon`（💬）、`p.chat-entry-title`（点击开始聊天）、`p.chat-entry-hint`（在独立窗口里对话）、`p.chat-entry-note`（`{{ chat.entryNote }}`）。点击即调 `chat.openWindow()`。

- [ ] **Step 2: 验证**

Run: `cd plugins-src/chat && npx vite build`
Expected: 成功。

- [ ] **Step 3: Commit**

```bash
git add plugins-src/chat/EntryCard.vue
git commit -m "feat: 聊天面板入口卡（EntryCard）"
```

---

### Task 5: SidebarPanel.vue

**Files:**
- Create: `plugins-src/chat/SidebarPanel.vue`

**Interfaces:**
- Consumes: `chat` store prop（`index`、`currentId`、`armedId`、`renamingId`、`sideOpen`、`locked()`、`createConversation()`、`switchConversation(id)`、`removeConversation(id)`、`armDelete(id)`、`beginRename(id)`、`commitRename(id, value)`、`cancelRename()`、`closeSide()`）；`chat-core.js` 的 `CONVERSATION_LIMIT`。
- Produces: 无。

- [ ] **Step 1: 实现模板**

对应旧 `chat-side` 区（520-536 + 967-1001）：

- `div.chat-side`（`:class="{ 'is-open': chat.sideOpen }"`）→ `div.chat-side-head` → `button.chat-new`（`+ 新对话`；`:disabled="chat.locked() || chat.index.length >= CONVERSATION_LIMIT"`；`:title` 满时为 `'会话太多了，删掉一些再新建'`，否则 `'新对话'`）+ `div.chat-side-list`。
- 每个会话一行 `div.chat-side-item`（`:class="{ 'is-active': item.id === chat.currentId }"`）：
  - 标题 `span.chat-side-item-title`（text + title 属性都是 `item.title`）；单击行 → `switchConversation(id)` + `closeSide()`；双击标题（`@dblclick.stop`）→ `beginRename(id)`。
  - `chat.renamingId === item.id` 时标题替换为 `input.chat-rename`：value 取 `item.title`，autofocus 并全选（`onMounted` 里 `focus()`+`select()`）；Enter → `commitRename(id, value)`；Escape → `cancelRename()`；blur → `commitRename(id, value)`（照旧 909-928）。
  - 删除 `button.chat-side-item-del`（`×`；`@click.stop` → `armDelete(id)`）：`chat.armedId === id` 时文字换 `确认删除？` 且加 `is-armed` 类；hover 显示逻辑走样式（已有）。任何 arm 状态互斥由 store 的 armDelete/disarm 保证。

- [ ] **Step 2: 验证**

Run: `cd plugins-src/chat && npx vite build`
Expected: 成功。

- [ ] **Step 3: Commit**

```bash
git add plugins-src/chat/SidebarPanel.vue
git commit -m "feat: 会话侧栏（SidebarPanel）：新建/重命名/两击删除"
```

---

### Task 6: MessageBubble.vue + MessageList.vue

**Files:**
- Create: `plugins-src/chat/MessageBubble.vue`
- Create: `plugins-src/chat/MessageList.vue`

**Interfaces:**
- Consumes: `MessageBubble` props：`message: Object`（`{ role, content, images? }`）、`chat: Object`；emit `zoom(name: string)`。`MessageList` props：`chat`；用 `chat.fileUrl(name)` 解析缩略图 src、`chat.openLightbox(src)`。
- Produces: 无。

- [ ] **Step 1: 实现 MessageBubble**

对应旧 `appendBubble`（670-703）：根 `div.chat-row`（`:class="'is-' + message.role"`）→ `div.chat-bubble`：`message.images?.length` 时先渲染 `div.chat-thumbs`（每个 `button.chat-thumb`，img `:src="chat.fileUrl(image.name)"`，点击 `emit('zoom', chat.fileUrl(image.name))`）；`message.content !== ''` 时渲染 `div.chat-text`。

- [ ] **Step 2: 实现 MessageList**

对应旧 `chat-log`（547-553 + 825-831）：

- 根 `div.chat-log`，ref 拿到元素。`chat.history.length === 0 && !chat.tail` 时显示 `p.chat-empty`（开始聊点什么吧）。
- `v-for` 渲染 `MessageBubble`（`:message` + `:chat`，`@zoom="chat.openLightbox"`）。
- `chat.tail` 非空时在其后渲染尾部气泡：`div.chat-row.is-assistant` → `div.chat-bubble`，class：`kind === 'streaming'` 加 `is-streaming`，`kind === 'error'` 加 `is-error`，文本即 `tail.text`。
- 自动滚底：`watch(() => [chat.history.length, chat.tail?.text?.length ?? 0], () => nextTick(() => { el.scrollTop = el.scrollHeight }))`。

- [ ] **Step 3: 验证**

Run: `cd plugins-src/chat && npx vite build`
Expected: 成功。

- [ ] **Step 4: Commit**

```bash
git add plugins-src/chat/MessageBubble.vue plugins-src/chat/MessageList.vue
git commit -m "feat: 消息列表与气泡（缩略图/流式/错误尾气泡）"
```

---

### Task 7: ComposeBox.vue

**Files:**
- Create: `plugins-src/chat/ComposeBox.vue`

**Interfaces:**
- Consumes: `chat` store prop（`draft`、`attachments`、`busy`、`hint`、`locked()`、`send()`、`onSendClick()`、`addFiles(files)`、`removeAttachment(name)`）；`chat-core.js` 的 `canSend`、`MAX_IMAGES`。
- Produces: 无。

- [ ] **Step 1: 实现模板**

对应旧 `chat-hint` + `chat-compose`（555-592）：

- `p.chat-hint`：`v-show="chat.hint !== ''"`，文本 `chat.hint`。
- `div.chat-compose` → 附件条 `div.chat-attach-strip`（`v-show="chat.attachments.length > 0"`：每个 `div.chat-attach`（img `:src="entry.url"`）+ `button.chat-attach-del`（`×`，点击 `chat.removeAttachment(entry.name)`））→ `div.chat-compose-row`：
  - `button.chat-plus`（`+`，title 添加图片；`:disabled="chat.locked() || chat.attachments.length >= MAX_IMAGES"`；点击触发隐藏 `input[type=file]`：`accept="image/png,image/jpeg,image/webp,image/gif"`、`multiple`、change 时 `chat.addFiles(Array.from(e.target.files))` 后 `e.target.value=''`——清空才能重选同一张）。
  - `textarea.chat-input`（placeholder 说点什么…，rows 1）：`:value="chat.draft"`、`@input="chat.draft = $event.target.value"`；keydown 守卫照旧 1168-1175 **逐行实现**（IME 判断、Enter/shiftKey、preventDefault、busy 时不发）。
  - `button.chat-btn`（`:class="{ 'is-stop': chat.busy }"`；`:title="chat.busy ? '停止' : '发送'"`；文本 busy 时 `■` 否则 `↑`；`:disabled="chat.busy ? false : (chat.locked() || !canSend(chat.draft, chat.busy, chat.attachments.length))"`；点击 `chat.onSendClick()`）。

- [ ] **Step 2: 验证**

Run: `cd plugins-src/chat && npx vite build`
Expected: 成功。

- [ ] **Step 3: Commit**

```bash
git add plugins-src/chat/ComposeBox.vue
git commit -m "feat: 输入区（ComposeBox）：IME 守卫、附件条、发送/停止"
```

---

### Task 8: ChatWindow.vue + Lightbox.vue

**Files:**
- Create: `plugins-src/chat/ChatWindow.vue`
- Create: `plugins-src/chat/Lightbox.vue`

**Interfaces:**
- Consumes: `chat` store prop；`SidebarPanel`（Task 5）、`MessageList`（Task 6）、`ComposeBox`（Task 7）；`chat-core.js` 的 `countImages`。
- Produces: 无。

- [ ] **Step 1: 实现 Lightbox**

对应旧 `lightbox`（594-600 + 1266-1270）：根 `div.chat-lightbox`（`v-show="src !== ''"`，点击 `emit('close')`）内一个 `img`（`:src="src"`、`alt=""`）。props：`src: { type: String, default: '' }`；`onMounted` 加 `document` keydown 监听（Escape 且 src 非空 → `emit('close')`），`onBeforeUnmount` 摘除——Esc 监听器的生命周期归这个组件。

- [ ] **Step 2: 实现 ChatWindow**

对应旧 `chat-shell`（517-619 + 1177-1288 的 shell 部分）：

- 根 `div.chat-shell`，事件：`@paste`（旧 1243-1250：过滤 `type.startsWith('image/')`，有图才 `preventDefault()` 并 `chat.addFiles`）、`@dragover`（旧 1252-1257：`types` 含 `Files` 才 preventDefault + `dropEffect='copy'`）、`@drop`（旧 1259-1264）。
- `<SidebarPanel :chat="chat" />`。
- `main.chat-main`：`button.chat-drawer`（`☰`，title 会话列表，`@click="chat.toggleSide()"`）+ `<MessageList :chat="chat" />` + `<ComposeBox :chat="chat" />` + `div.chat-foot`：
  - `button.chat-clear`（删除对话）：`:disabled="chat.locked()"`；`:class="{ 'is-armed': chat.armedId === CURRENT_ARM }"`；armed 时文本 `确认删除？` 否则 `删除对话`；点击 `chat.armDelete(CURRENT_ARM)`（从 useChat.js import `CURRENT_ARM`）。
  - `span.chat-notice`（`chat.notice`）、`span.chat-count`：`countImages(chat.history) > 0 ? \`${chat.history.length} 条 · 图 ${n} 张\` : \`${chat.history.length} 条\``（旧 643-646）。
- `<Lightbox :src="chat.lightboxSrc" @close="chat.closeLightbox()" />`。
- hint 展示已由 ComposeBox 负责；`createConversation` 后的 input 聚焦：ComposeBox 里 `watch(() => chat.currentId, () => nextTick(() => textarea.focus()))`（对应旧 1076，本任务补进 ComposeBox）。

- [ ] **Step 3: 验证**

Run: `cd plugins-src/chat && npx vite build`
Expected: 成功，单文件产物。

- [ ] **Step 4: Commit**

```bash
git add plugins-src/chat/ChatWindow.vue plugins-src/chat/Lightbox.vue plugins-src/chat/ComposeBox.vue
git commit -m "feat: 聊天窗口布局（ChatWindow）与图片查看（Lightbox）"
```

---

### Task 9: 构建安装替换 + 全量验证

**Files:**
- Modify: `plugins/com.desktoppet.chat/index.js`（构建产物覆盖）
- Modify: `plugins/com.desktoppet.chat/manifest.json`（构建产物覆盖，内容与旧版一致）

**Interfaces:**
- Consumes: 全部前序任务的产物。
- Produces: 已安装的 Vue 版聊天插件，旧版不再存在。

- [ ] **Step 1: 构建并安装**

```bash
cd plugins-src/chat && npx vite build && cd ../.. \
&& cp plugins-src/chat/dist/index.js plugins/com.desktoppet.chat/index.js \
&& cp plugins-src/chat/dist/manifest.json plugins/com.desktoppet.chat/manifest.json
```

Expected: `plugins/com.desktoppet.chat/` 里只剩 `index.js`、`manifest.json`，均为构建产物。

- [ ] **Step 2: 全量测试**

Run: `npx vitest run`
Expected: 全绿，特别是 `src/services/plugin-chat.test.ts`（现在 import `plugins-src/chat/chat-core.js`）与 `plugin-docs.test.ts`（插件 id 未变）。

- [ ] **Step 3: 应用构建不受影响**

Run: `pnpm build`
Expected: `vue-tsc --noEmit && vite build` 成功（tsconfig 只含 `src/**`，plugins-src 不在其内）。

- [ ] **Step 4: 手动冒烟（跑起 `pnpm dev` / tauri 应用逐项确认）**

1. 面板入口卡可点开独立窗口；窗口标题「聊天」。
2. 发一条消息：流式出现、气泡末尾 `▍` 闪烁；发送中再按 Enter 不并发第二个请求。
3. 发送中点 ■：文字保留、末尾补「（已停止）」；重开窗口确认这条停止回复**不在**历史里。
4. 中文输入法候选词状态下按 Enter 只上屏不发送；Shift+Enter 换行。
5. 拖图/粘贴图进窗口；第 5 张被「最多 4 张」挡住；附件条可移除（移除后存储里无孤儿文件）。
6. 双击会话名重命名（Enter 保存 / Esc 取消）；删除按钮两次点击生效、3 秒不动自动复原；删当前会话后自动落到下一个。
7. 关掉窗口立刻重开：会话与图片还在；此时若上一轮还在流式，确认已中止（宿主日志无继续收流迹象）。
8. 有条件的话用旧版遗留数据（storage 里有 `history` 键、无 `conversations`）启动一次：迁移成「以前的对话」且只迁一次。

- [ ] **Step 5: Commit**

```bash
git add plugins/com.desktoppet.chat
git commit -m "feat: 聊天插件切换为 Vue 版构建产物"
```
