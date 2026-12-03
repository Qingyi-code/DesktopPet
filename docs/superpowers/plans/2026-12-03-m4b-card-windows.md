# 组件窗口与卡片占位态（M4 Phase B）实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让插件卡片能"炸"成独立窗口（`ctx.requestExpand()`），面板里的原位变成占位；窗口关闭后实例在原位重新 `mount`，全程同一个 `instanceId`、同一时刻只有一个 `mount`。

**Architecture:** 面板是窗口的唯一所有者——创建、聚焦、关闭、几何记忆都在面板窗口里做，插件窗口自己不认识面板。窗口身份由 `label = card-<instanceId>` 决定，`main.ts` 按 label 前缀路由到第三个根组件 `CardWindow.vue`。`requestExpand` 的判定逻辑全部是纯函数，落地到 Tauri 的只有一层薄壳服务。

**Tech Stack:** Tauri 2.x（`WebviewWindow`、`onMoved`/`onResized`/`tauri://destroyed`）、Vue 3 + TypeScript、Vitest。

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-pet-design.md` §8.1 组件窗口、§8.3.3 三种内容状态、§8.4.3 `CardContext`

## Global Constraints

- 同时存在的组件窗口最多 **8** 个，超出的 `requestExpand()` 返回 `{ ok: false, reason: 'too-many-windows' }`。
- 组件窗口默认 **640×480**，最小 **480×360**；声明在清单 `contributes.cards[].window`，缺省用上面这组值。
- 组件窗口配置固定：`decorations: true`、`resizable: true`、`skipTaskbar: false`。
- **转移，不镜像**：面板里该实例卸载并变占位，窗口关闭后原位重新 mount；同一时刻只有一个 `mount`。
- 一个实例最多一个窗口，`label` 固定 `card-<instanceId>`；重复请求只 `setFocus()`。
- 面板隐藏或关闭不影响组件窗口；应用退出时一起销毁。
- 窗口位置尺寸存 `layout.json` 的 `windows` 段：`{ [instanceId]: { x, y, width, height } }`，与网格布局互不影响。**坐标与尺寸一律物理像素**。
- 占位态插件不参与——它此时没有 `mount`，占位是宿主的固定版式。
- 三种状态（正常 / 已开窗 / 加载失败）卡片外观完全一致，只有内容区不同；切换时 `instanceId`、网格坐标、档位都不变。
- 本期仍**不提供** `ctx.services`（M5 范围）。

## Review Focus

- **插件窗口开着时，用户从面板删掉该卡片** → 窗口必须跟着关掉，否则留下一个继续跑定时器的孤儿窗口，而且它在 `layout.json` 里已经没有对应条目。
- **第 9 个 `requestExpand()`** → 必须返回 `too-many-windows` 而不是抛错或静默失败，插件要能自己提示。
- **清单里 `minWidth > defaultWidth`** → 窗口不能比最小尺寸还小；写反的清单不该产出非法窗口。
- **`layout.json` 的 `windows` 段损坏或条目是别的实例** → 只丢这一段，不能把整份布局判成损坏（`items` 还是好的，判损坏会触发备份+重建，用户的卡片全没）。
- **插件 `mount` 抛错** → 卡片显示错误与重试，不能白屏，也不能让那次失败留下一个"已开窗"的假占位。

---

### Task 1: 清单 `window` 声明贯通到 `CardSpec`

**Files:**
- Modify: `src-tauri/src/plugins.rs`（`CardDecl` 结构 + 一个解析测试）
- Modify: `src/lib/grid.ts`（`CardWindow` 类型、`CardSpec.window`）
- Modify: `src/services/plugin-registry.ts`（`normalizeCardWindow`）
- Test: `src/services/plugin-registry.test.ts`

**Interfaces:**
- Consumes: 现有 `CardDecl`、`CardSpec`、`manifestToCards()`。
- Produces:
  - Rust `pub struct WindowDecl { default_width, default_height, min_width, min_height: Option<u32> }`，挂在 `CardDecl.window`（`Option`）。
  - `export interface CardWindow { width: number; height: number; minWidth: number; minHeight: number }`
  - `CardSpec.window?: CardWindow`
  - `export function normalizeCardWindow(decl?: ManifestWindowDecl): CardWindow | undefined`
  - `export interface ManifestWindowDecl { defaultWidth?: number; defaultHeight?: number; minWidth?: number; minHeight?: number }`

- [ ] **Step 1: Rust 侧透传字段（先写测试）**

在 `plugins.rs` 的 `tests` 里加：

```rust
#[test]
fn window_decl_is_parsed_through() {
    let manifest: Manifest = serde_json::from_str(r#"{
        "id": "com.test.hello", "name": "Hello",
        "contributes": { "cards": [{
            "id": "c", "title": "C", "sizes": [{ "id": "s", "w": 1, "h": 1 }],
            "window": { "defaultWidth": 700, "minHeight": 400 }
        }]}
    }"#).unwrap();
    let window = manifest.contributes.unwrap().cards[0].window.clone().unwrap();
    assert_eq!(window.default_width, Some(700));
    assert_eq!(window.min_height, Some(400));
    assert_eq!(window.default_height, None);
}

#[test]
fn window_decl_is_optional() {
    let manifest: Manifest = serde_json::from_str(OK_MANIFEST).unwrap();
    assert!(manifest.contributes.unwrap().cards[0].window.is_none());
}
```

- [ ] **Step 2: 运行，确认失败**

Run: `cd src-tauri && cargo test plugins::tests::window_decl`
Expected: 编译失败，`no field window on type CardDecl`。

- [ ] **Step 3: 实现 `WindowDecl` 并挂到 `CardDecl`**

`#[serde(rename_all = "camelCase")]`，四个字段全为 `Option<u32>` + `#[serde(default)]`——清单只写其中一个也要能解析。

- [ ] **Step 4: 运行，确认通过**

Run: `cd src-tauri && cargo test plugins::tests::`
Expected: 12 passed。

- [ ] **Step 5: 前端映射（先写测试）**

`plugin-registry.test.ts` 追加：

```ts
it('清单 window 声明映射成 CardSpec.window，按最小尺寸兜底', () => {
  const [card] = manifestToCards(manifest({
    contributes: { cards: [{
      id: 'c', title: 'C', sizes: [{ id: 's', w: 2, h: 2 }],
      window: { defaultWidth: 300, minWidth: 480, defaultHeight: 700 },
    }] },
  }))
  expect(card.window).toEqual({ width: 480, height: 700, minWidth: 480, minHeight: 360 })
})

it('没声明 window 时不产出该字段', () => {
  const [card] = manifestToCards(manifest())
  expect(card.window).toBeUndefined()
})
```

- [ ] **Step 6: 运行，确认失败**

Run: `pnpm vitest run src/services/plugin-registry.test.ts`
Expected: FAIL，`card.window` 为 `undefined`。

- [ ] **Step 7: 实现 `normalizeCardWindow`**

规则：四个字段都没有 → `undefined`；否则 `width = max(defaultWidth ?? 640, minWidth ?? 480)`，`height = max(defaultHeight ?? 480, minHeight ?? 360)`，`minWidth`/`minHeight` 用各自缺省。**先夹取再落盘**，别指望窗口创建时再纠正（那时已经显示出来了）。

- [ ] **Step 8: 运行全部前端测试**

Run: `pnpm test`
Expected: 74 passed（72 + 2，另加 Rust 侧 2 个）。

- [ ] **Step 9: 提交**

```bash
git add src-tauri/src/plugins.rs src/lib/grid.ts src/services/plugin-registry.ts src/services/plugin-registry.test.ts
git commit -m "feat: carry card window declaration from manifest to CardSpec"
```

---

### Task 2: `layout.json` 增加 `windows` 段

**Files:**
- Modify: `src/services/layout.ts`
- Modify: `src/services/layout.test.ts`
- Modify: `src/windows/PanelWindow.vue`（`persist()` 带上 `windows`）

**Interfaces:**
- Consumes: 现有 `LayoutFile`、`parseLayoutDetailed()`、`emptyLayout()`。
- Produces:
  - `export interface CardWindowRect { x?: number; y?: number; width: number; height: number }`
  - `export interface LayoutFile { version: 1; items: StoredItem[]; windows: Record<string, CardWindowRect> }`
  - `export function pruneWindows(items: StoredItem[], windows: Record<string, CardWindowRect>): Record<string, CardWindowRect>`
  - `parseLayout()` 的返回值从此**一定**带 `windows`（缺段 → `{}`）。

- [ ] **Step 1: 更新既有断言并补新用例**

`layout.test.ts` 里 5 处 `toEqual({ version: 1, items: [] })` 改成 `toEqual({ version: 1, items: [], windows: {} })`，然后追加：

```ts
it('windows 段损坏只丢该段，不算整份损坏', () => {
  const raw = JSON.stringify({ version: 1, items: [], windows: 'nope' })
  const result = parseLayoutDetailed(raw)
  expect(result.corrupt).toBe(false)
  expect(result.layout.windows).toEqual({})
})

it('丢掉宽高非正数的窗口条目，保留合法的', () => {
  const raw = JSON.stringify({
    version: 1, items: [],
    windows: { a: { x: 10, y: 20, width: 640, height: 480 }, b: { width: 0, height: 480 } },
  })
  expect(parseLayout(raw).windows).toEqual({ a: { x: 10, y: 20, width: 640, height: 480 } })
})

it('pruneWindows 清掉已不存在的实例', () => {
  const items = [{ i: 'a', cardKey: 'k', sizeId: 's', x: 0, y: 0 }]
  const windows = { a: { width: 640, height: 480 }, gone: { width: 640, height: 480 } }
  expect(Object.keys(pruneWindows(items, windows))).toEqual(['a'])
})
```

- [ ] **Step 2: 运行，确认失败**

Run: `pnpm vitest run src/services/layout.test.ts`
Expected: FAIL，`windows` 为 `undefined`。

- [ ] **Step 3: 实现解析与清洗**

`sanitizeWindows(value: unknown): Record<string, CardWindowRect>`：非对象 → `{}`；逐条要求 key 非空、`width`/`height` 有限且 > 0，`x`/`y` 有限时保留否则省略。**`windows` 段有问题不算 `corrupt`**——`items` 好着就不该触发备份重建。

- [ ] **Step 4: 运行，确认通过**

Run: `pnpm test`
Expected: 77 passed（74 + 3）。

- [ ] **Step 5: 面板持久化带上 windows**

`PanelWindow.vue`：新增 `const windows = ref<Record<string, CardWindowRect>>({})`，加载布局时赋值 `result.windows`，`persist()` 改为 `saveLayout({ version: 1, items: items.value, windows: windows.value })`。

- [ ] **Step 6: 类型检查**

Run: `npx vue-tsc --noEmit`
Expected: 无输出。

- [ ] **Step 7: 提交**

```bash
git add src/services/layout.ts src/services/layout.test.ts src/windows/PanelWindow.vue
git commit -m "feat: persist card window rects in layout.json"
```

---

### Task 3: 卡片窗口的纯逻辑

**Files:**
- Create: `src/lib/card-window.ts`
- Test: `src/lib/card-window.test.ts`

**Interfaces:**
- Consumes: `CardSpec`。
- Produces:
  - `export const MAX_CARD_WINDOWS = 8`
  - `export const DEFAULT_CARD_WINDOW: CardWindow`（640×480，min 480×360）
  - `export function cardWindowLabel(instanceId: string): string`
  - `export function instanceIdFromLabel(label: string): string | null`
  - `export function resolveCardWindowSize(card: CardSpec | null): CardWindow`
  - `export function canOpenCardWindow(openCount: number): boolean`
  - `export function resolveCardState(input: { expanded: boolean; moduleStatus: 'ok' | 'no-code' | 'failed' }): 'normal' | 'expanded' | 'failed'`

- [ ] **Step 1: 写测试**

```ts
import { describe, expect, it } from 'vitest'
import {
  canOpenCardWindow, cardWindowLabel, instanceIdFromLabel,
  resolveCardState, resolveCardWindowSize,
} from './card-window'

describe('cardWindowLabel', () => {
  it('用 card-<instanceId> 往返', () => {
    expect(cardWindowLabel('inst_1')).toBe('card-inst_1')
    expect(instanceIdFromLabel('card-inst_1')).toBe('inst_1')
  })

  it('不是组件窗口的 label 返回 null', () => {
    expect(instanceIdFromLabel('panel')).toBeNull()
    expect(instanceIdFromLabel('pet')).toBeNull()
    expect(instanceIdFromLabel('card-')).toBeNull()
  })
})

describe('resolveCardWindowSize', () => {
  it('卡片没声明时用 640×480 / 480×360', () => {
    expect(resolveCardWindowSize(null)).toEqual({
      width: 640, height: 480, minWidth: 480, minHeight: 360,
    })
  })

  it('清单把最小尺寸写得比默认大时，默认跟着抬上去', () => {
    expect(
      resolveCardWindowSize({
        key: 'k', cardId: 'c', title: 'C', pluginId: 'p', pluginName: 'P',
        defaultSizeId: 's', sizes: [{ id: 's', w: 1, h: 1 }],
        window: { width: 300, height: 200, minWidth: 480, minHeight: 360 },
      })
    ).toEqual({ width: 480, height: 360, minWidth: 480, minHeight: 360 })
  })
})

describe('canOpenCardWindow', () => {
  it('第 9 个窗口被拒绝', () => {
    expect(canOpenCardWindow(7)).toBe(true)
    expect(canOpenCardWindow(8)).toBe(false)
  })
})

describe('resolveCardState', () => {
  it('加载失败优先于已开窗：用户要能看到重试', () => {
    expect(resolveCardState({ expanded: true, moduleStatus: 'failed' })).toBe('failed')
  })

  it('其余三种组合', () => {
    expect(resolveCardState({ expanded: true, moduleStatus: 'ok' })).toBe('expanded')
    expect(resolveCardState({ expanded: false, moduleStatus: 'ok' })).toBe('normal')
    expect(resolveCardState({ expanded: false, moduleStatus: 'no-code' })).toBe('normal')
  })
})
```

- [ ] **Step 2: 运行，确认失败**

Run: `pnpm vitest run src/lib/card-window.test.ts`
Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现**

`instanceIdFromLabel` 只认 `card-` 前缀且后半段非空；`resolveCardWindowSize` 的夹取与 Task 1 的 `normalizeCardWindow` 同一套规则（那里是"清单 → 声明"，这里是"声明 → 实际窗口尺寸"，允许传 `null`）。

- [ ] **Step 4: 运行，确认通过**

Run: `pnpm vitest run src/lib/card-window.test.ts`
Expected: 7 passed。

- [ ] **Step 5: 提交**

```bash
git add src/lib/card-window.ts src/lib/card-window.test.ts
git commit -m "feat: add pure card window helpers"
```

---

### Task 4: 窗口管理器（薄壳）

**Files:**
- Create: `src/services/card-windows.ts`

**Interfaces:**
- Consumes: `CardWindow`、`CardSpec`、Task 2 的 `CardWindowRect`、Task 3 的 `cardWindowLabel` / `resolveCardWindowSize` / `canOpenCardWindow`。
- Produces:
  - `export interface CardWindowStore { keys(): string[]; get(instanceId: string): CardWindowRect | undefined; set(instanceId: string, rect: CardWindowRect): void; delete(instanceId: string): void }`
  - `export function configureCardWindows(store: CardWindowStore): void`
  - `export function isCardWindowExpanded(instanceId: string): boolean`
  - `export function subscribeCardWindows(cb: (instanceId: string, expanded: boolean) => void): () => void`
  - `export async function requestExpand(card: CardSpec, instanceId: string, opts?: ExpandOptions): Promise<ExpandResult>`
  - `export async function closeCardWindow(instanceId: string): Promise<void>`
  - `export async function closeAllCardWindows(): Promise<void>`

- [ ] **Step 1: 实现 `requestExpand`**

顺序必须是：已开 → `setFocus()` 返回 `{ ok: true }`；`canOpenCardWindow(store.keys().length)` 为假 → `{ ok: false, reason: 'too-many-windows' }`；`new WebviewWindow(...)` 失败（`onCreated` reject）→ `{ ok: false, reason: 'failed' }`。

窗口参数：`url: 'index.html'`、`title: opts?.title ?? card.title`、`width/height/minWidth/minHeight` 取 `resolveCardWindowSize(card)`、`decorations: true`、`resizable: true`、`skipTaskbar: false`。

已存几何存在时，`onCreated` 之后用 `PhysicalPosition` / `PhysicalSize` 覆盖——**不要**把物理坐标换算成逻辑再交给创建参数，DPI 混合屏下会整屏错位（`PetWindow.vue` 里有同样的坑，注释别删）。

注册窗口事件：`onMoved` / `onResized` 写 `store.set(instanceId, rect)`（**防抖 300ms**，拖动会连续触发）；`once('tauri://destroyed')` 里 `store.delete(instanceId)` 并通知订阅者 `false`。

`opts.width/height` 只作为"想要更大"的参考：与声明尺寸取 `Math.max`，仍然受 `minWidth`/`minHeight` 下限约束。

- [ ] **Step 2: 实现 `closeCardWindow` / `closeAllCardWindows`**

`closeCardWindow`：没有对应窗口时**静默返回**（删除卡片时常会调到）；有则 `destroy()`。`closeAllCardWindows` 遍历当前 map，应用退出时调用。

- [ ] **Step 3: 验证**

Run: `npx vue-tsc --noEmit`
Expected: 无输出。

本任务是薄壳，判定逻辑都在 Task 3 的纯函数里，单元测试不覆盖 Tauri 调用。手动验证放在 Task 7。

- [ ] **Step 4: 提交**

```bash
git add src/services/card-windows.ts
git commit -m "feat: add card window manager"
```

---

### Task 5: `ctx` 增加 `requestExpand` / `isExpanded` / `onExpandChanged`

**Files:**
- Modify: `src/lib/plugin-api.ts`
- Modify: `src/lib/card-context.ts`
- Modify: `src/components/CardHost.vue`

**Interfaces:**
- Consumes: Task 4 的 `requestExpand(card, instanceId, opts)`、`isCardWindowExpanded`、`subscribeCardWindows`。
- Produces:
  - `export interface ExpandOptions { width?: number; height?: number; title?: string }`
  - `export type ExpandResult = { ok: true } | { ok: false; reason: 'not-supported' | 'too-many-windows' | 'failed' }`
  - `CardContext` 新增 `requestExpand(opts?: ExpandOptions): Promise<ExpandResult>`、`readonly isExpanded: boolean`、`onExpandChanged(cb: (expanded: boolean) => void): () => void`
  - `CardContextHandle` 新增 `setExpanded(expanded: boolean): void`

- [ ] **Step 1: 改类型契约**

`plugin-api.ts` 加 `ExpandOptions` / `ExpandResult`，`CardContext` 补三个成员。**`isExpanded` 是只读**——插件不能自己宣称已开窗。

- [ ] **Step 2: 改 `createCardContext`**

新增可选参数 `isExpanded?: boolean`、`requestExpand?: (opts?: ExpandOptions) => Promise<ExpandResult>`：

- 缺省 `requestExpand` 返回 `{ ok: false, reason: 'not-supported' }`（组件窗口里的实例、以及没接管理器的宿主都走这条）。
- `isExpanded` 存在闭包里，`ctx.isExpanded` 每次读当前值。
- `setExpanded` 变化时同步 `ctx.isExpanded` 并通知 `onExpandChanged` 订阅者；值没变不通知（`destroyed` 与手动关闭会各触发一次，重复通知会让插件闪一下）。

- [ ] **Step 3: `CardHost` 接线**

挂载时：`isExpanded: isCardWindowExpanded(props.instanceId)`、`requestExpand: (opts) => requestExpand(card, props.instanceId, opts)`；并 `subscribeCardWindows((id, expanded) => { if (id === props.instanceId) handle?.setExpanded(expanded) })`，订阅的取消函数放进 `teardown()`。

**卸载顺序**：先调插件返回的清理函数，再 `handle.dispose()`。反过来插件会在已销毁的 DOM 上收尾。

- [ ] **Step 4: 验证**

Run: `npx vue-tsc --noEmit && pnpm test`
Expected: 无输出；77 passed（本期没有新增单测，逻辑判定已在前三个任务）。

- [ ] **Step 5: 提交**

```bash
git add src/lib/plugin-api.ts src/lib/card-context.ts src/components/CardHost.vue
git commit -m "feat: expose requestExpand on card context"
```

---

### Task 6: 面板侧三态与删除联动

**Files:**
- Create: `src/components/CardPlaceholder.vue`
- Modify: `src/services/plugin-runtime.ts`（`loadCardModule` 返回状态）
- Modify: `src/components/CardHost.vue`
- Modify: `src/windows/PanelWindow.vue`

**Interfaces:**
- Consumes: Task 3 的 `resolveCardState`；Task 4 的 `closeCardWindow`；Task 2 的 `pruneWindows`。
- Produces:
  - `export type CardModuleStatus = 'ok' | 'no-code' | 'failed'`
  - `export interface LoadedCardModule { status: CardModuleStatus; module?: CardModule; error?: string }`
  - `loadCardModule(card: CardSpec): Promise<LoadedCardModule>`（替换现有 `getCardModule`）
  - `CardPlaceholder` props：`{ state: 'expanded' | 'failed'; title: string; message?: string }`，emits：`focus`、`retry`

- [ ] **Step 1: 运行时区分三种结果**

`no-code` = 该 `pluginId` 既不在内置模块表也不在磁盘插件集合里（内置示例卡就是这种）；`failed` = 源码读取失败、`activate` 抛错、或插件声明了该 `cardId` 却没有 `registerCard`。`failed` 要带上 `error` 文案（截断到 120 字符，别把堆栈糊在 100px 的卡片里）。

- [ ] **Step 2: 占位组件**

两种版式同一套骨架：标题一行 + 说明一行 + 一个按钮（`已开窗` → "点击聚焦"；`failed` → "重试"）。沿用 `.dp-card-title` 的字号与 `on-surface-variant` 配色，不加边框不开阴影——三态外观必须一致。

- [ ] **Step 3: `CardHost` 按状态分支**

`expanded` 为真时**不挂载插件**：`teardown()` 后直接渲染占位（`state: 'expanded'`）。`failed` 时渲染占位并显示 `error`，`retry` 重新走 `loadCardModule`。`no-code` 保持现状——宿主画标题。

`expanded` 变化要用 `watch` 触发卸载/重挂，而不是只改 `v-show`：转移的定义就是"面板里没有 mount"。

- [ ] **Step 4: 面板接线**

`PanelWindow.vue`：`expandedIds = ref<Set<string>>(new Set())`；`CardHost` 传 `:expanded="expandedIds.has(item.i)"`；订阅 `subscribeCardWindows` 增删 `expandedIds`。

**不要用 `Object.keys(windows)` 初始化 `expandedIds`**：`windows` 段只是几何记忆，重启后这些窗口并不存在。按它初始化会让所有开过窗的卡片下次启动一律变成"已开窗"占位，而窗口根本没开。本期也不做启动时自动重开窗口。

`deleteInstance()` 末尾加：`void closeCardWindow(instanceId)`，并在 `windows` 上 `pruneWindows(items.value, windows.value)` 后 `persist()`——删卡片必须把窗口和它的几何记录一起清掉。

- [ ] **Step 5: 验证**

Run: `npx vue-tsc --noEmit && pnpm test`
Expected: 无输出；77 passed。

- [ ] **Step 6: 提交**

```bash
git add src/components/CardPlaceholder.vue src/components/CardHost.vue src/services/plugin-runtime.ts src/windows/PanelWindow.vue
git commit -m "feat: show expanded/failed placeholders in panel cards"
```

---

### Task 7: 组件窗口页面与路由

**Files:**
- Create: `src/windows/CardWindow.vue`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: `instanceIdFromLabel`；`configurePluginRuntime` / `loadPluginCatalog`；`loadLayout`；`CardHost`。
- Produces: `main.ts` 的三路路由（`pet` / `card-*` / 其余为面板）。

- [ ] **Step 1: 路由**

```ts
const label = getCurrentWindow().label
const instanceId = instanceIdFromLabel(label)
const root = label === 'pet' ? PetWindow : instanceId ? CardWindow : PanelWindow
```

`CardWindow` 需要 `instanceId`，用 `provide` 或在 `createApp(root, { instanceId })` 里传 prop——选后者，少一层注入。

- [ ] **Step 2: 窗口内容**

`CardWindow.vue` 顺序：`loadPluginCatalog()` → `configurePluginRuntime()` → `loadLayout()` → 用 `instanceId` 在 `items` 里找条目 → 找到就渲染 `CardHost`（`expanded` 恒为 `true`，让 `ctx.isExpanded` 为真）；找不到（卡片已被删）显示"这张卡片已被删除"并在 800ms 后 `getCurrentWindow().close()`。

**每个 webview 有独立模块实例**：这里要重新 `activate` 一次，不能指望和面板共用（§8.4.2 第 6 条）。

窗口根样式：铺满、无外边距、`overflow: hidden`、背景 `var(--dp-color-surface-container)`——系统标题栏已经给了外框，卡片再套一层圆角会很怪。

- [ ] **Step 3: 手动验收**

Run: `pnpm tauri dev`

1. 先在 `examples/hello-plugin/index.js` 里加一个"在窗口中打开"按钮，`click` 时调 `card.requestExpand()` 并把返回值打到 `card.log`；把插件重新拷进 `<appData>/plugins/`，重置 `layout.json` 让面板重新扫描。
2. 开窗后面板原位变成"已在独立窗口打开 · 点击聚焦"，点它能聚焦回窗口。
3. 关掉窗口，面板原位重新出现计时中的番茄钟，**数字接着走**（面板那边是重新 mount，插件从 25:00 起算属于预期；要验证的是"没有两个实例同时在跑"）。
4. 拖动窗口改位置、缩放改尺寸 → 关掉应用重开 → 窗口回到上次的位置尺寸。
5. 连开 9 个 → 第 9 个返回 `too-many-windows`，不新增窗口。
6. 窗口开着时从面板删掉该卡片 → 窗口一起消失。
7. 把 `<appData>/plugins` 里某个正在用的插件挪走再重开 → 卡片显示错误与"重试"，面板其余部分正常。
8. 窗口开着时点面板标题栏的关闭按钮（`hide()`）→ 组件窗口仍在；重新打开面板，占位态还在。

- [ ] **Step 4: 提交**

```bash
git add src/windows/CardWindow.vue src/main.ts examples/hello-plugin/index.js
git commit -m "feat: render expanded cards in their own window"
```

---

## 完成后应达到的状态

- 插件调 `ctx.requestExpand()` 能把卡片转移到独立窗口；重复调用只聚焦。
- 面板原位是占位，窗口关闭后实例在原位重新 `mount`，同一时刻只有一个 `mount`。
- 窗口位置尺寸写进 `layout.json` 的 `windows` 段，重启后恢复；删卡片同时清窗口与几何记录。
- 第 9 个窗口被拒绝，返回 `too-many-windows`。
- 插件加载失败时卡片显示错误与重试，不白屏、不影响其他卡片。
