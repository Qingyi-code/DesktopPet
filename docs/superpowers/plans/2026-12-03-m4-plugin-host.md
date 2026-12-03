# 桌面宠物 · 第三部分：插件宿主（M4）实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让面板里的卡片真正由插件提供——宿主扫描插件目录、读清单、按需 blob 加载 `index.js`、把 `ctx` 交给插件、把插件渲染结果挂进卡片外框；添加抽屉按插件分组显示真实插件。

**Architecture:** Rust 只做两件事：扫描 `<appData>/plugins/*/manifest.json` 并校验（不执行代码）、按 `pluginId` 返回 `index.js` 源码。加载与执行全在前端：`Blob` → `URL.createObjectURL` → 动态 `import()` → `activate(ctx)` → `registerCard` → 每个实例 `mount(el, ctx)`。宿主在卡片内容层挂 Shadow DOM，`ctx` 由宿主构造，插件只能通过它拿能力。

**Tech Stack:** Tauri 2.x 命令 + `serde`、Vue 3 + TypeScript、Vite、Vitest、`grid-layout-plus`。

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-pet-design.md` §8.3.3、§8.4

## 范围说明

设计文档里的 M4 含三块：清单扫描与加载、`ctx` API、`requestExpand()` + 占位态。三块一次做完会让"能跑通"被"窗口生命周期"拖住，所以拆成两期：

| 阶段 | 覆盖 | 交付物 | 本文件 |
|---|---|---|---|
| **A（本次）** | 扫描、清单校验、blob 加载、`activate`/`registerCard`/`mount`、卡片宿主组件、样例插件、抽屉接真实插件 | 装一个插件文件夹，重开面板就能在抽屉里看到它，添加后卡片里跑的是插件代码 | ✅ |
| **B（后续）** | `requestExpand()`、组件窗口（§8.1）、三种内容状态与占位（§8.3.3）、`onExpandChanged` | 卡片可以"炸"成独立窗口 | ❌ 另起一份 |

**M5 服务不在本计划内**：`ctx.services`（storage / events / notify / pet / llm）整体留给 M5。本期 `ctx` 故意不含 `services`，而不是塞一个"内存版 storage"——那种实现会让插件作者以为数据存住了，重开应用才发现没了。宁可少一个字段，也不给假接口。

## 现状差距（开工前必须对齐）

已完成：面板网格、布局持久化、编辑态拖拽/删除/撤销、添加抽屉（按插件分组可折叠、一档一项）、`CardSpec` 带 `pluginId`/`pluginName`。

未完成：

| 缺口 | 现在是什么 | 目标 |
|---|---|---|
| 插件来源 | `src/lib/demo-cards.ts` 里硬编码 4 张 | 硬编码的降级为「内置插件」，另加磁盘扫描的真实插件 |
| Rust 命令 | 只有 `layout.rs` | 新增 `plugins.rs`：`list_plugins`、`read_plugin_source` |
| 执行插件代码 | 无 | blob ESM 加载 + `activate` 缓存 |
| 卡片内容 | 宿主画一行标题文字 | Shadow DOM 里由插件 `mount()` 渲染 |
| `ctx` | 无 | `src/lib/plugin-api.ts` 的类型 + 运行时构造 |

**关键约束**：已有 `layout.json` 里存的是 `cardKey`（如 `demo.clock`）。内置插件的 `key` **保持原样不动**，磁盘插件的 `key` 用 `pluginId:cardId`。`key` 对宿主是不透明存储键，不做格式统一，否则老布局会整批失效。

## Task 1: Rust 侧扫描插件目录

**Files:**
- Create: `src-tauri/src/plugins.rs`
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: 清单结构体**

按 §8.4.1 反序列化，字段用 `#[serde(rename_all = "camelCase")]`（清单是 `defaultSize` / `sizes` / `contributes`）：

```rust
pub struct Manifest { id, name, version, engines, main, contributes }
pub struct CardDecl { id, title, default_size, sizes }
pub struct SizeSpec { id, w, h, label }
```

`engines`、`main`、`contributes` 全部可选——缺字段的插件是残废但不是崩溃。

- [ ] **Step 2: 扫描**

`plugins_root(app) = <appData>/plugins`。目录不存在时返回空数组，不建目录——用户没装插件是常态，别在人家磁盘上凭空造文件夹。

每个子目录：

1. 目录名必须是安全 token（`[A-Za-z0-9._-]+`，不以 `.` 开头）。
2. 读 `manifest.json`；解析失败 → 记 `error`，继续扫下一个。
3. `manifest.id` 必须等于目录名。不等就报错：否则存储命名空间会和文件夹对不上，删插件时清不干净数据。
4. `main` 缺省 `index.js`；必须是相对路径（拒绝 `..`、绝对路径、盘符），文件必须存在且 ≤ 8MB。
5. `sizes` 为空 → 报错；`w` 超过 8 列 → 夹到 8 并记 warning（§8.3.2 落位规则第 5 条）。

结果项 `{ dir, manifest?, warnings, error? }`：**一个坏插件不能挡住其他插件**。

- [ ] **Step 3: 读源码命令**

`read_plugin_source(plugin_id)`：校验 token → `canonicalize` → 必须是 `plugins_root` 的子路径（防 `../` 越界）→ 体积上限 → 返回字符串。

- [ ] **Step 4: 纯函数测试**

`cargo test` 覆盖：安全 token 判定、`..` 与绝对路径被拒、`w > 8` 被夹到 8、`sizes` 为空判为错误。

## Task 2: 前端注册表

**Files:**
- Create: `src/services/plugin-registry.ts`
- Create: `src/lib/plugin-api.ts`（类型契约）
- Create: `src/plugins/builtin.ts`

- [ ] **Step 1: 契约类型**

`src/lib/plugin-api.ts` 只放类型，不引宿主实现：`PluginContext`、`CardContext`、`CardModule`、`PluginModule`、`CardSize`、`ThemeAccess`、`Logger`。**先有契约再有实现**，否则插件作者拿到的是"看代码猜"。

本期 `CardContext` 不含 `services` 与 `requestExpand`（见范围说明），字段：`pluginId`、`cardId`、`instanceId`、`instanceIndex`、`size`、`onResize`、`theme`、`log`、`onDispose`。

- [ ] **Step 2: 清单 → CardSpec**

纯函数 `manifestToCards(manifest): CardSpec[]`：`key = pluginId + ':' + cardId`，`pluginName = manifest.name`，`defaultSize` 缺失或写错时取 `sizes[0]`。

- [ ] **Step 3: 内置插件**

`src/plugins/builtin.ts`：把现有 4 张示例卡包装成「内置示例」插件，另加样例番茄钟。内置插件与磁盘插件走同一套 `CardSpec`/`PluginModule` 接口，唯一区别是代码不从 blob 来。

- [ ] **Step 4: 汇总**

`loadPluginCards()`：`invoke('list_plugins')` + 内置插件 → `{ groups, cards, warnings }`。磁盘插件按 `manifest.id` 去重，内置优先。

- [ ] **Step 5: 测试**

`plugin-registry.test.ts`：清单映射、档位夹取、`defaultSize` 回落、坏插件不参与列表。

## Task 3: 运行时加载

**Files:**
- Create: `src/services/plugin-runtime.ts`

- [ ] **Step 1: 激活缓存**

`activatePlugin(pluginId)` 返回 `Promise<ActivatedPlugin>`，用 `Map<string, Promise<…>>` 缓存：同一插件**只 `activate` 一次**，并发调用共享同一个 Promise（否则两个卡片同时挂载会激活两遍，两个计时器）。

- [ ] **Step 2: 加载路径**

内置插件直接调 `module.activate(ctx)`；磁盘插件：

```
invoke('read_plugin_source') → new Blob([src], {type:'text/javascript'})
  → URL.createObjectURL → import(/* @vite-ignore */ url) → mod.activate(ctx)
```

失败要区分三种可归因原因：清单没通过校验、源码读取失败、`activate` 抛异常。统一降级为"该插件的所有卡片显示宿主占位"，不让异常冒到面板。

- [ ] **Step 3: 卡片模块查表**

`getCardModule(pluginId, cardId)`：激活成功后从 `registerCard` 收集的 map 里取。插件声明了卡片却没 `registerCard` → 该卡片显示占位并记 warning。

## Task 4: 卡片宿主组件

**Files:**
- Create: `src/components/CardHost.vue`
- Modify: `src/windows/PanelWindow.vue`

- [ ] **Step 1: Shadow DOM 挂载**

`<div class="card-host">` → `attachShadow({mode:'open'})` → 放进 `<div id="dp-card-root">` → 交给插件 `mount(root, ctx)`。插件的 DOM 天然隔离，宿主只负责给 `el`。

CSS 变量能穿透 shadow 边界继承，所以主题不用注入任何东西；`ctx.theme.getColor` 读 `document.documentElement` 上的 `--dp-color-*`。

- [ ] **Step 2: 尺寸推送**

用 `ResizeObserver` 观察 `.card-host`，尺寸变化时调 `onResize` 回调。`CardSize` 里同时给 `width/height`（CSS px）和 `cols/rows`（网格单位）——插件排版要前者，判断"我是不是变小了"要后者。

**不要**用 grid 的 `item.w/h` 推像素：那要先知道列宽，容易和真实布局差几个像素。

- [ ] **Step 3: 卸载**

组件 `onBeforeUnmount` 调插件 `mount` 返回的 dispose，再清掉 `ctx.onDispose` 注册的回调。删除卡片、容器销毁都要走这条路径，否则插件的定时器会一直跑。

- [ ] **Step 4: 无模块降级**

`getCardModule` 返回空（内置示例卡、插件加载失败、插件没注册该卡）时，卡片里显示宿主画的标题文字。**现有 4 张示例卡就是这条路**，所以重构后它们看起来不该有任何变化。

## Task 5: 样例插件（番茄钟）

**Files:**
- Create: `src/plugins/pomodoro.ts`

- [ ] **Step 1: 纯 DOM 实现**

不依赖 Vue，只用 `document.createElement`：一个大号 `MM:SS`、一个开始/暂停按钮、一个重置按钮。三档尺寸各给一套排布（1 档只显示数字，大档多显示一行状态文字）——正好演示"按 `sizeId` 分支"这个插件侧的核心约定。

- [ ] **Step 2: 遵守生命周期**

`activate` 里 `registerCard`；`mount` 里开 `setInterval`，返回的函数里 `clearInterval`。实例状态放在 `mount` 闭包里，**不要放 `activate`**——两个番茄钟实例共用一个计时器是这类插件最经典的 bug。

- [ ] **Step 3: 肉眼验收**

添加两个番茄钟，分别开始，两个数字必须各走各的；删掉其中一个，另一个不受影响。

## Task 6: 面板接线与验收

**Files:**
- Modify: `src/windows/PanelWindow.vue`
- Modify: `src/lib/demo-cards.ts`

- [ ] **Step 1: 卡片来源改为注册表**

`cards` 从 `loadPluginCards()` 来，`cardsByKey` 由它派生。加载顺序：先注册表、再布局——首启播种需要知道有哪些卡片。

- [ ] **Step 2: 抽屉不变**

`AddCardDrawer` 已经在按 `pluginId` 分组，`:cards` 换成注册表的结果即可。装 0 个插件时显示"还没有安装插件"，此时只剩内置分组。

- [ ] **Step 3: 未知卡片**

布局里存的 `cardKey` 找不到对应卡片（插件被删）→ `resolveSize` 回落 1×1，标题显示原始 key。**不删数据**：插件重装回来，卡片应该原地复活。

- [ ] **Step 4: 验收**

```bash
pnpm test && npx vue-tsc --noEmit && cd src-tauri && cargo test
```

再把一个手写插件丢进 `<appData>/plugins/com.test.hello/`，重开面板：抽屉出现 `Hello` 分组，添加后卡片里是插件渲染的 DOM。

## 完成后应达到的状态

- 插件目录里放一个文件夹（`manifest.json` + `index.js`），重开面板就在抽屉里多一组。
- 卡片内容是插件 `mount()` 画的，在 Shadow DOM 里，宿主样式不会串进去。
- 同一插件只 `activate` 一次；每个实例各自 `mount` / dispose，互不影响。
- 坏插件（清单错、源码越界、`activate` 抛错）不拖垮面板，只让自己那组卡片显示占位。
- 现有 4 张示例卡与已保存布局行为不变。

## 未覆盖（下一份计划）

1. **M4 Phase B**：`requestExpand()`、组件窗口 `card-<instanceId>`、占位态与"点击聚焦"、`onExpandChanged`、`layout.json` 的 `windows` 段。
2. **M5 服务**：`ctx.services` 全量（storage 绑 `instanceId`、`sharedStorage`、events、notify、pet、llm）、`ctx.asset()` 与 asset 协议、插件启停与"重新加载"。
3. 设置页（插件列表、禁用、开发者模式指向 `localhost`）。
