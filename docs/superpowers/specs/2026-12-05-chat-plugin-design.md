# 聊天插件设计

## 背景与目标

面板上放一张「聊天」卡片，点一下打开独立窗口，在窗口里和模型对话：消息流式出现，能中途停，能清空。走宿主已经提供的能力，不改公共 API。

## 非目标

- 多会话、会话列表、重命名。
- 窗口里的模型选择器、可配置的系统提示词。
- 面板卡片显示对话摘要——两个窗口是不同的 webview，没有事件通道，摘要只会是过期内容，看起来像坏了。
- Markdown / 代码高亮渲染：纯文本气泡。
- 不新增宿主能力，不动 `plugin-api.ts`。

## 约束

- 插件是单文件 ESM：`main` 只指向一个文件，宿主用 blob 加载，所以**不能 import 任何东西**（包括其他插件文件）。
- 只能用 `ctx` 给的：`services.llm`、`services.storage`、`log`、`requestExpand`、`isExpanded`。
- 样式写成内联 `<style>` 字符串，颜色/字号只用 `--dp-*` 变量。
- `src/services/plugin-docs.test.ts` 要求 `plugins/*/manifest.json` 里的每个 id 都在 `docs/*.md` 出现过：加清单的同一次提交必须加一行文档。

## 方案

- **A. 复用卡片窗口**（选中）：清单里声明 `window`，点击时 `requestExpand()`。开出来是真正的系统窗口（标题栏、可缩放、几何记忆），宿主零改动。
- **B. 宿主新增聊天窗口类型**：能从托盘/快捷键打开，但要改公共契约、加窗口生命周期，且用户当前设置是「关面板即退出」，收益不大。

## 设计

### 清单

`plugins/com.desktoppet.chat/manifest.json`：id `com.desktoppet.chat`，卡片 `chat`，尺寸小 2×2 / 中 3×3，`window: { defaultWidth: 560, defaultHeight: 520, minWidth: 360, minHeight: 320 }`。

### 两种形态（同一份 `mount`，按 `ctx.isExpanded` 分支）

面板态：图标 + 「点击开始聊天」+ 「在独立窗口里对话」，整张卡可点，调 `requestExpand({ title: '聊天' })`。失败时把原因写在一行（`not-supported` → 「这张卡不支持独立窗口」；`too-many-windows` → 「窗口开太多了，关掉几个再试」）。

窗口态：

```
┌ 消息区（可滚动）──────────────┐
│              你好 ← 右对齐     │
│ 你好，需要什么帮助？ ← 左对齐   │
│ 正在写…（流式追加，末尾█）      │
├───────────────────────────────┤
│ [ 说点什么…          ] [发送]  │
│ 清空对话 · 12 条               │
└───────────────────────────────┘
```

- Enter 发送、Shift+Enter 换行；`canSend(draft, busy)` 为真才发。
- 发送中底部按钮变「停止」；点击 `break` 掉迭代器，保留已收到的文字，并补一句「（已停止）」。
- 空历史时消息区显示「开始聊点什么吧」。

### 历史

storage 键 `history`，存 `{ role, content }[]`。

- `HISTORY_LIMIT = 40`，`trimHistory()` 取最近 40 条；裁剪后如果第一条是 `assistant` 就丢掉它（OpenAI 兼容接口不接受以 assistant 开头的对话）。
- `loadHistory(raw)` 归一化：非数组 → `[]`；丢掉 role 不在三值里、content 不是字符串的项；再走一次 `trimHistory`。
- 每次成功收发后落盘；「清空对话」清空内存并 `storage.remove('history')`。

### 请求

`buildRequest(history, text)` 返回 `{ messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...history, { role: 'user', content: text }] }` 的 `messages` 数组，不改入参。`SYSTEM_PROMPT` 固定一句。

### 错误

`errorText(code)`：

| `code` | 文案 |
| --- | --- |
| `config` | 请先在 设置 → 模型 里配置接口地址与 Key |
| `auth` | Key 不对或没有权限，去 设置 → 模型 检查 |
| `rate-limit` | 请求太频繁，稍后再试 |
| `network` | 网络不通，检查代理或接口地址 |
| `server` | 模型服务出错：<原始信息> |
| `aborted` | 已停止 |

错误渲染成一条 assistant 气泡，输入框恢复可用。

### 清理

`mount` 返回的函数里：中断进行中的请求（`stopRequested = true`，迭代器 `break`）、移除监听。关窗口时请求必须停，不能继续烧额度。

## 遗留

- 面板卡片不显示摘要，对话只在窗口里；关窗口再打开能读回历史。
- 历史按条数裁剪，不做 token 估算，长消息可能超出模型上下文（会以 `server` 错误呈现）。
- 不支持复制/重发。
