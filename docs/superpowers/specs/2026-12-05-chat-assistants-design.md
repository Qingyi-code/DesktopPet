# 聊天助理系统设计

## 背景与目标

聊天插件（`plugins-src/chat/`，Vue 版）增加「自定义助理」：用户可创建多个助理，每个助理 = **名称 + 图片头像 + 系统提示词**；左侧会话列表以助理为集合收纳，切换助理只看该助理的会话；新增一个窗口内的助理管理面板。附带修复：窄窗口下侧栏打开后没有收起入口（覆盖层 z-index 3 盖住了 ☰ 按钮 z-index 2）。

## 非目标

- 不做每助理的模型参数（温度等是应用全局设置，插件请求带不了）。
- 不做长期记忆/知识库。
- 不做独立的宿主设置窗口（插件只有 `requestExpand`，设置做在聊天窗口内部）。
- 不在消息气泡旁显示头像（后续可加）。

## 约束

- 沿用现有 Vue 插件架构：单文件 dist、样式在 `index.js` 的 STYLE、`--dp-*` 变量。
- 插件 storage 是实例作用域的 1MB 总额度：**助理上限 20**（`ASSISTANT_LIMIT`），会话上限 30 不变（全局共享）。
- 头像图复用 `images.js` 的压缩管线（长边 1280 JPEG）+ `files.save({ ext: 'jpg' })`，存进插件 files 配额（200MB）。
- `buildRequest` 增加系统提示词参数但**保留默认值** `SYSTEM_PROMPT`——`src/services/plugin-chat.test.ts` 的既有调用不破。
- 宿主代码不动（`plugin-api.ts` 等）。
- 现有数据无损迁移：老会话归入「默认助理」。

## 方案

- **A. 助理 = 名称 + 图片头像 + 提示词，设置面板在聊天窗口内（选中）**：用户选定；头像走 files 服务。
- B. emoji 头像替代图片：零上传逻辑，但用户明确要图片头像。
- C. 独立设置窗口：插件 API 开不了第二类窗口，被宿主能力排除。

## 设计

### 数据模型（chat-core.js 纯函数 + 常量）

- 固定默认助理：`DEFAULT_ASSISTANT = { id: 'default', name: '默认助理', prompt: SYSTEM_PROMPT, avatar: null }`，不可删除、不可改 id；**名称、头像、提示词都可编辑**，编辑结果写入 `assistants` 键（读归一化时默认助理强制在头部且以存储值为准）——它和普通助理的唯一区别是不可删、不可改 id、不在列表时自动补位。
- storage 键 `assistants`：`{ id, name, prompt, avatar? }[]`，`avatar` 是 files 文件名。**默认助理不存进去**，读取时若列表里没有 `id === 'default'` 就头部补上——即使用户清空了存储也在。
- 纯函数（照会话系列的样子写，均可测）：
  - `loadAssistants(raw)`：归一化（非数组 → []；id/name/prompt 类型不对的项丢；`avatar` 非字符串删掉该字段；去重 id；上限 20；默认助理强制在头部且 name/prompt 以存储值为准）。
  - `findAssistant(list, id)`、`addAssistant(list, a, limit)`（满返回 null）、`updateAssistant(list, id, patch)`（name/prompt 空白不收、avatar 可设 null）、`removeAssistant(list, id)`（default 不可删，返回原数组）。
  - `nextAssistantTitle(...)` 不需要——助理名用户手填。
- 会话索引项增加 `assistantId`：`loadConversations(raw, assistantIds = null)` 归一化时缺省补 `'default'`；**传了助理 id 列表时，`assistantId` 不在列表里的会话也归回 `'default'`**（级联删除中途写失败、手改数据留下的孤儿会话不再隐身占额度）；不传则不校验（既有测试兼容）。`newConversation(id, now, assistantId)` 加第三参。30 上限仍按全局计。`migrateLegacy` 产出的会话对象不经 `loadConversations`，由 useChat 的 init 在迁移落盘时补 `assistantId: 'default'`。

### 侧栏重组（SidebarPanel.vue）

```
┌──────────────────────┐
│ (🅰 助理A ▾)      [×] │ ← 助理切换下拉 + 收起按钮
│ [+ 新对话]            │
│ 会话1              × │ ← 只显示当前助理的会话
│ 会话2              × │
└──────────────────────┘
```

- 助理切换：当前助理头像（`files.url`）+ 名字的按钮，点开一个下拉列表（头像+名字+会话数），选中即切换；**新建助理入口也在这里**（列表尾部「+ 新助理」→ 打开管理面板）。下拉用现有 `chat-side` 同款样式，收起时一并关。
- **收起修复**：收起按钮放进侧栏头部，`chat.sideOpen = false`；`☰` 抽屉按钮改为**侧栏关闭时显示**（去掉 `@media` 里 `.chat-drawer { display: none }` 的宽度限制，改成由 `sideOpen` 驱动两个宽段一致：关闭 → ☰ 可见，打开 → × 可见）。初始值挂载时读一次容器 `clientWidth`（阈值 760）：宽则 `sideOpen = true`，窄则 false；**不做 resize 监听**——拖动改变宽度后侧栏保持当前开关态，用户点 ☰/× 即可。
- 会话列表过滤 `chat.index.filter(c => c.assistantId === chat.currentAssistantId)`；`touchConversation` 顺序不变（全局最近使用）。

### 助理管理面板（新组件 AssistantPanel.vue，窗口内覆盖层）

- 从下拉的「+ 新助理」或助理条目的「编辑」打开；样式对齐 lightbox 的覆盖层做法。
- 列表态：每个助理一行（头像、名称、编辑、删除）；默认助理可编辑但无删除按钮。
- 编辑态：头像预览 + 「上传头像」按钮（`file input accept="image/*"` → `checkImage`/`compressImage`/`files.save`；换头像时删旧文件）；名称输入；提示词 textarea；保存/取消。校验：名称空白不收；助理满 20 时新建入口禁用并提示（复用会话满的文案模式）。
- 删除助理：两次点击确认（复用 armDelete 模式）；**其名下会话连同图片文件一起删**（遍历 `index.filter(assistantId)`，逐会话 `files.remove` 图片 + `storage.remove(conv:id)`，再删头像文件）；若删的是当前助理，切到默认助理。

### store（useChat.js）新增

- state：`assistants`、`currentAssistantId`、`assistantPanelOpen`、助理下拉的 `assistantMenuOpen`、面板操作的 arm 状态复用 `armedId`。
- **切换语义**：`switchAssistant(id)` 关菜单后，`currentId` 切到该助理**最近的一个会话**（`touchConversation` 顺序里它的第一条）；一个都没有就自动新建一个空会话（复用 createConversation 的兜底写法）——否则 send 会把新助理的提示词拼进旧助理的会话。随后按需 `loadCurrent`。
- **持久化语义**：`currentAssistantId` 不落盘。init 选会话沿用现状（`index[0]`），选中助理 = `index[0].assistantId`——最近用过的助理自然被恢复，不新增 storage 键。
- 动作：`switchAssistant(id)`、`openAssistantPanel()/closeAssistantPanel()`、`saveAssistant(patch, newAvatarFile?)`（含旧头像回收）、`removeAssistantById(id)`（级联删会话）、面板内头像预览走本地 dataUrl，保存时才落 files。
- `init()` 扩展：读 `assistants` → `loadAssistants` → 补默认；迁移点：`loadConversations` 归一化已补 `assistantId`，无需另写迁移。
- `send()`/`persistConversation()`：系统提示词取 `currentAssistant.prompt`；会话落盘不变。

### buildRequest 签名

`buildRequest(history, userMessage, dataUrls = {}, systemPrompt = SYSTEM_PROMPT)`——最后一项替换首条 system 消息。既有测试（不传第四参）不受影响；新增用例：自定义提示词出现在首位。

### 样式（index.js STYLE 增量）

侧栏头部两按钮、助理下拉、面板覆盖层（复用 `.chat-lightbox` 的 fixed inset 0 思路）、头像圆角类、表单输入类（参考 `.chat-rename`/`.wx-input` 的既有写法）。全部 `--dp-*`。

### 测试

- chat-core 新纯函数进 `plugin-chat.test.ts`（它已 import `plugins-src/chat/chat-core.js`，直接加用例）：`loadAssistants` 归一化/默认助理强制在位/上限、`addAssistant` 满、`removeAssistant` default 不可删、`loadConversations` 缺 `assistantId` 补 default、`buildRequest` 自定义提示词。
- store/组件沿用既有约定：构建通过 + 手动冒烟（本次冒烟清单并入计划）。

## 留给实现者

- 下拉/覆盖层的具体 DOM 结构与动画（可无动画）。
- 头像在切换下拉与管理面板里的尺寸（建议 20px / 48px 两档）。
- 助理会话数为 0 时下拉的显示文案。
