# 聊天插件 Vue 化设计

## 背景与目标

`plugins/com.desktoppet.chat/index.js` 是 1325 行的原生 DOM 单文件，逻辑与 UI 混在一起。现在把它按 `plugins-src/` 的 Vue 约定重写，放进 `plugins-src/chat/`，拆成低耦合的组件与纯逻辑模块。**行为一个不减**：多会话、流式回复、图片收发、停止、迁移、错误文案全部保持原样，只换实现方式。构建产物直接替换 `plugins/com.desktoppet.chat/`，不与旧版共存。

## 非目标

- 不加任何新功能：不做 Markdown 渲染、不做模型选择器、不做可配置系统提示词、不做新交互。
- 不改宿主 API（`plugin-api.ts` 不动）。
- 不做 Vue 版与旧版的共存开关——旧版被直接替换。

## 约束

- 宿主用 blob import 加载单文件 ESM：Vite lib 模式必须压成一个 `dist/index.js`，不能有 sibling chunk（沿用 `_template/vite.config.js`，含 `process.env.NODE_ENV` define 与 `codeSplitting: false`）。
- **样式必须写在 `index.js` 的 `STYLE` 字符串里**：lib 模式会把 SFC 样式抽成 `dist/style.css`，宿主不会加载它。组件里一律不写 `<style>`。
- 颜色/字号只用 `--dp-*` 变量。
- 插件 id 沿用 `com.desktoppet.chat`，卡片 id 仍是 `chat`：
  - storage 与 files 配额下的会话历史、图片文件无缝继承；
  - `src/services/plugin-docs.test.ts` 要求插件 id 在 docs 里出现过——id 不变，文档不用改。
- 构建完成后手动把 `dist/` 的 `index.js`、`manifest.json` 拷进 `plugins/com.desktoppet.chat/`（weather-vue 的先例）。
- 测试跑根目录 `pnpm test`（vitest），照 `weather.test.js` 的模式写纯逻辑测试。

## 方案（三选一，已选 A）

- **A. 纯逻辑核心 + 组合式 store + 展示组件分层（选中）**：可测的纯函数、单一状态源、组件只管渲染。文件多但每个小而独立。
- **B. App.vue 持有全部状态，props/emit 下发**：文件少几个，但 App.vue 五六百行，组件间靠长 props 链耦合，与低耦合目标相反。
- **C. provide/inject 全局 store**：单窗口单实例，过度设计。

## 设计

### 文件清单与职责

```
plugins-src/chat/
├── manifest.json        # 照抄旧版（id/name/cards/window 原样）
├── vite.config.js       # 照抄 _template（路径自推导，不用改）
├── index.js             # 入口：CARD_ID、STYLE、mount 分流到 App；不含业务
├── chat-core.js         # 全部纯函数，从旧版原样搬：trimHistory/loadHistory/
│                        # pushMessage/shouldRestoreHistory/会话系列（new/load/
│                        # find/add/rename/remove/setFiles/touch/migrate）/
│                        # canSend/checkImage/buildContent/buildRequest/
│                        # imagesOfConversation/countImages/errorText/
│                        # expandErrorText/storageErrorText + 全部常量
├── images.js            # 压缩、dataUrl、读回字节的浏览器 API 封装
├── useChat.js           # 组合式 store：唯一的可变状态源 + 全部动作
└── *.vue                # 展示组件（见下）
```

**宿主测试的处置（我的决定，可推翻）**：`src/services/plugin-chat.test.ts` 从旧插件文件 import 约 25 个纯逻辑符号，`plugins/com.desktoppet.chat/index.js` 被替换后会在导入时挂掉。处置：把它的 import 路径改成 `plugins-src/chat/chat-core.js`，测试本体不动——纯函数原样搬家，测试跟着源走，不再另写 `chat-core.test.js` 造出两份重复覆盖。

### 组件切分与通信规则

- `App.vue` — 按 `ctx.isExpanded` 分流：`EntryCard` 或 `ChatWindow`。
- `EntryCard.vue` — 面板入口卡：整卡可点调 `requestExpand`，失败原因写在一行（复用 `expandErrorText`）。
- `ChatWindow.vue` — 布局壳：`SidebarPanel + MessageList + ComposeBox + Lightbox`，lightbox 的开关状态归它管。
- `SidebarPanel.vue` — 会话列表：新建/重命名（双击）/删除（两次点击）/会话满提示。
- `MessageList.vue` — 滚动区：`MessageBubble` 列表 + 流式中的光标气泡 + 自动滚底。
- `MessageBubble.vue` — 单条气泡：纯文本 + 缩略图（点缩略图 emit 给上层开 lightbox）。
- `ComposeBox.vue` — 输入框（Enter 发送 / Shift+Enter 换行）、附件条、文件选择、发送/停止按钮。
- `Lightbox.vue` — 图片查看。

通信规则：组件只从 `useChat()` 拿 state 与动作；跨组件事件（如气泡点图）沿父链 emit 上去。**组件之间不互相 import**，耦合点收敛在 `useChat.js` 与 `chat-core.js`。

### useChat store

- **按挂载实例的工厂，不是模块级单例**：宿主允许同一卡片的多个实例同时开窗，每个实例用各自 instance 作用域的 storage 重新挂载。`useChat(ctx)` 在 `App.vue` 的 setup 里以本次挂载的 `ctx` 调用，状态全部闭在实例里——与旧版 mount 闭包行为一致，两个窗口互不串扰。
- 入参 `ctx`（`services.storage/files/llm`、`log`、`isExpanded`）。
- state：`index`（会话索引）、`currentId`、`history`、`draft`、`attachments`、`busy`、`streaming`（流式中的文字）、`lightbox`、各类提示文案。
- 动作：`send`（先落用户消息→流式收→assistant 入库→touch 会话→storage 持久化）、`stop`（`break` 迭代器，保留已收文字补「（已停止）」）、`createConversation`（满 30 挡住并说明）、`removeConversation`（连带 `files.delete` 回收孤儿图片）、`renameConversation`、`switchConversation`、`addAttachments`、`dispose`、`openWindow` 前的数据准备。
- `dispose`（index.js 的 mount 卸载函数里调用）：置 disposed 中止进行中的流式循环（否则关窗后还在读回复，花用户的钱）、删掉尚未发送的附件文件（`files.remove`）、移除文档级 Esc 监听。
- 持久化策略与旧版一致：用户消息发出即落盘、会话索引与当前会话写入 storage、读回失败时给出「读失败」态且不覆盖已有数据。

### 行为保持清单（以旧版为准，逐项不丢）

历史裁剪（40 条、开头 assistant 全丢）、旧数据归一化、`migrateLegacy` 只迁一次、图片额度（单条 4 张 / 10MB / 请求里 3 条带图消息共 8 张）、图片文件回收、`QUOTA_EXCEEDED` 与各错误码的人话文案、流式停止、会话满挡新建、双击重命名、两次点击删除、关窗清理（中止流、删未发送附件、Esc 监听）。

### 测试

新测试不另写：`src/services/plugin-chat.test.ts` 的 import 改指 `plugins-src/chat/chat-core.js` 后原样保留，作为纯逻辑的回归网。`images.js` 依赖浏览器 API，不进单测。

## 留给实现者

- STYLE 迁移：旧版 295–460 行的样式整段搬进 `index.js`，类名可随组件语义微调但视觉不变。
- DOM 结构允许为 Vue 重写做等价调整（如滚动锚定方式），用户可见行为不变。
- 组件内部的实现细节（composable 拆分粒度、模板写法）。
