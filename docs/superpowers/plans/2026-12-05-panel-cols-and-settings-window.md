# 面板列数可配置 + 独立设置窗口 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让面板列数由 `settings.json` 的 `panel.cols` 决定（4–12，默认 8，改完即时重排），并把设置搬进独立窗口，两个窗口共用一套抽出来的窗口外壳。

**Architecture:** 列数是一个纯数字设置：`mergeSettings` 归一化，`grid.ts` 的几何函数与 `layout-ops.ts` 的 `findFirstFit` 全部显式接收 `cols`，`reflowItems` 负责按阅读顺序重装，加载时用 `needsReflow` 做一次自愈。设置窗由 Rust 按需创建（存在则聚焦、关闭即销毁），摆位是纯函数 `place_beside`。`WindowChrome` 只做背景 / 1px 描边 / 标题栏 / 工具栏插槽 / 关闭事件，不碰 Tauri。

**Tech Stack:** Vue 3 + TypeScript + Vitest + grid-layout-plus；Tauri 2（Rust 侧新建窗口与物理像素摆位）；CSS 变量。

**Spec:** `docs/superpowers/specs/2026-12-05-panel-columns-and-settings-window-design.md`

## Global Constraints

- 列数范围 4–12，默认 8；非有限数或非数字一律回落 8，数字先四舍五入再钳制。
- 设置只存一份：所有写盘走 `useSettings.update`（先改界面、失败回滚、再广播 `dp://settings-changed`）；设置窗与面板各自读文件，不共享内存。
- 列宽 = `columnWidth(内容区宽, cols)`，行高 = 列宽（格子正方形）；面板最小宽 720 不随列数改变（12 列时格子约 51px 是接受的代价）。
- 换列数必须按 `(y, x)` 阅读顺序重装：不丢卡、不重叠；重排后清空撤销快照。
- 展开的组件窗口内部栅格固定 8×8（`CARD_CONTENT_COLS`），插件声明的卡片宽度按当前列数在渲染态收窄。
- 设置窗：720×640、最小 600×520、`decorations(false)`、不透明、可调整大小、普通窗口（不 `alwaysOnTop`、不做 `transient`/child）；关闭即销毁。
- 窗口标签 `settings` 与 `card-*` 必须写进 `src-tauri/capabilities/default.json` 的 `windows`，否则窗口内 `invoke` 全被拒。
- `WindowChrome` 不得 import Tauri API、服务层或 `useSettings`；关闭只 `emit('close')`，摆位与生命周期留在窗口侧。
- 布局与摆位逻辑必须是纯函数，能在 vitest / cargo test 里覆盖。

## Review Focus

- 4 列面板里出现插件声明的 3 宽卡（3×3 档位）：`toRenderItems` 与 `reflowItems` 都必须把 `w` 钳到 `cols` 以内，不能把网格撑破或算出负 `x` → Task 3、Task 4 的测试。
- 列数 12 → 4 的重排：卡片数量、`i`、`cardKey`、`sizeId` 全保留，结果无重叠且顺序按原 `(y, x)` → Task 4 的 `reflowItems` 测试。
- `settings.json` 丢失导致 `cols` 回到 8、而 `layout.json` 里 `x` 到 11：启动时 `needsReflow` 必须判为真并落盘一次，越界卡片不能凭空消失 → Task 4 的 `needsReflow` 测试 + Task 6 的手工验收。
- 设置窗打开后 `invoke` 全被拒（`settings` 漏配 capability）：齿轮打开窗、改主题、改列数都得真的生效 → Task 9 的手工验收。
- 面板按「隐藏」关闭后设置窗残留，再点齿轮聚焦到一个用户以为已关的窗 → Task 9 的 `close_settings` 联动与手工验收。

---

### Task 1: 列数常量与归一化

**Files:**
- Modify: `src/lib/grid.ts`
- Modify: `src/lib/layout-ops.ts`
- Modify: `src/services/plugin-registry.ts:3`、`:98`
- Modify: `src/windows/PanelWindow.vue:51`、`:136`、`:373`
- Modify: `src/windows/CardWindow.vue:9-10`、`:21`
- Test: `src/lib/grid.test.ts`

**Interfaces:**
- Produces: `DEFAULT_GRID_COLS = 8`、`MIN_GRID_COLS = 4`、`MAX_GRID_COLS = 12`、`CARD_CONTENT_COLS = 8`、`normalizeCols(value: unknown): number`，从 `src/lib/grid.ts` 导出。
- 删除旧名 `GRID_COLS`（不保留别名，避免两套常量并存）。

- [ ] **Step 1: 写失败测试**

在 `src/lib/grid.test.ts` 顶部把 `GRID_COLS` 换成 `DEFAULT_GRID_COLS`（含 `GRID_COLS * colW` 那条），并追加：

```ts
import {
  DEFAULT_GRID_COLS,
  MAX_GRID_COLS,
  MIN_GRID_COLS,
  normalizeCols,
} from './grid'

describe('normalizeCols', () => {
  it('非数字与缺失回落默认 8', () => {
    expect(normalizeCols(undefined)).toBe(DEFAULT_GRID_COLS)
    expect(normalizeCols('6')).toBe(8)
    expect(normalizeCols(Number.NaN)).toBe(8)
    expect(normalizeCols(Number.POSITIVE_INFINITY)).toBe(8)
  })

  it('四舍五入后钳在 4–12', () => {
    expect(normalizeCols(3)).toBe(MIN_GRID_COLS)
    expect(normalizeCols(3.6)).toBe(4)
    expect(normalizeCols(8.6)).toBe(9)
    expect(normalizeCols(13)).toBe(MAX_GRID_COLS)
    expect(normalizeCols(-1)).toBe(MIN_GRID_COLS)
  })
})
```

- [ ] **Step 2: 运行，确认红**

Run: `pnpm exec vitest run src/lib/grid.test.ts`
Expected: FAIL——`normalizeCols` 不是 `grid.ts` 的导出（模块解析失败或 undefined）。

- [ ] **Step 3: 实现常量与旧名替换**

`src/lib/grid.ts` 顶部：

```ts
export const DEFAULT_GRID_COLS = 8
export const MIN_GRID_COLS = 4
export const MAX_GRID_COLS = 12
/** 展开的组件窗口内部栅格，固定 8×8，不跟面板列数变 */
export const CARD_CONTENT_COLS = 8
export const GRID_MARGIN = 8

export function normalizeCols(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_GRID_COLS
  return Math.min(MAX_GRID_COLS, Math.max(MIN_GRID_COLS, Math.round(value)))
}
```

把 `columnWidth` / `clampX` 的默认参数 `GRID_COLS` 改成 `DEFAULT_GRID_COLS`。

机械替换其余引用：

- `src/lib/layout-ops.ts`：`import { DEFAULT_GRID_COLS, ... }`，`findFirstFit` 默认值同步改名。
- `src/services/plugin-registry.ts`：改用 `CARD_CONTENT_COLS`（那是「组件内部 8 列上限」，不是面板默认列数），注释改成「组件内部栅格固定 8 列，超过会横穿整个网格」。
- `src/windows/PanelWindow.vue`：import 与 `:col-num`、键盘移动的 `GRID_COLS` 改成 `DEFAULT_GRID_COLS`（Task 6 再换成 `cols`）。
- `src/windows/CardWindow.vue`：`cols` 与 `rows` 都改用 `CARD_CONTENT_COLS`。

- [ ] **Step 4: 运行，确认绿**

Run: `pnpm exec vitest run src/lib/grid.test.ts src/lib/layout-ops.test.ts`
Expected: PASS；再跑 `pnpm exec vue-tsc --noEmit`，exit 0（确认没有漏改的 `GRID_COLS` 引用）。

- [ ] **Step 5: 提交**

```bash
git add src/lib/grid.ts src/lib/grid.test.ts src/lib/layout-ops.ts src/services/plugin-registry.ts src/windows/PanelWindow.vue src/windows/CardWindow.vue
git commit -m "refactor(grid): add column count constants and normalizer"
```

---

### Task 2: 设置字段 `panel.cols`

**Files:**
- Modify: `src/services/settings.ts:24-27`、`:62-65`、`:111`
- Test: `src/services/settings.test.ts`

**Interfaces:**
- Consumes: `normalizeCols`（Task 1）。
- Produces: `Settings['panel']['cols']: number`，`DEFAULT_SETTINGS.panel.cols = 8`；`mergeSettings` 保证返回的 `cols` 永远在 4–12。

- [ ] **Step 1: 写失败测试**

在 `src/services/settings.test.ts` 的 `mergeSettings` describe 内追加：

```ts
it('列数缺失或非法回落 8，越界钳到 4–12', () => {
  expect(DEFAULT_SETTINGS.panel.cols).toBe(8)
  expect(mergeSettings({}).panel.cols).toBe(8)
  expect(mergeSettings({ panel: { cols: 4 } }).panel.cols).toBe(4)
  expect(mergeSettings({ panel: { cols: 3 } }).panel.cols).toBe(4)
  expect(mergeSettings({ panel: { cols: 13 } }).panel.cols).toBe(12)
  expect(mergeSettings({ panel: { cols: '9' } }).panel.cols).toBe(8)
  expect(mergeSettings({ panel: 'oops' }).panel.cols).toBe(8)
})
```

- [ ] **Step 2: 运行，确认红**

Run: `pnpm exec vitest run src/services/settings.test.ts`
Expected: FAIL——`DEFAULT_SETTINGS.panel.cols` 是 `undefined`。

- [ ] **Step 3: 实现**

`Settings` 的 `panel` 加 `cols: number`；`DEFAULT_SETTINGS.panel` 加 `cols: 8`。

`mergeSettings` 在 general 归一化之后追加（`panel` 被手工改成非对象时整组回落，不能直接 cast）：

```ts
if (!isRecord(merged.panel)) merged.panel = structuredClone(DEFAULT_SETTINGS.panel)
const panel = merged.panel as Record<string, unknown>
panel.cols = normalizeCols(panel.cols)
```

`import { normalizeCols } from '../lib/grid'`。

- [ ] **Step 4: 运行，确认绿**

Run: `pnpm exec vitest run src/services/settings.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/services/settings.ts src/services/settings.test.ts
git commit -m "feat(settings): add panel.cols setting"
```

---

### Task 3: 几何函数接收列数

**Files:**
- Modify: `src/lib/grid.ts:81-110`
- Test: `src/lib/grid.test.ts`

**Interfaces:**
- Produces: `columnWidth(gridWidth: number, cols = DEFAULT_GRID_COLS, marginPx = GRID_MARGIN): number`、`clampX(x: number, w: number, cols = DEFAULT_GRID_COLS): number`、`toRenderItems(items: StoredItem[], cards: CardSpec[], cols = DEFAULT_GRID_COLS): RenderItem[]`。`toRenderItems` 返回的 `w = Math.min(size.w, cols)`，`h` 不变。

- [ ] **Step 1: 写失败测试**

在 `src/lib/grid.test.ts` 对应 describe 内追加：

```ts
it('按当前列数算列宽：900 宽 4 列是 215', () => {
  expect(columnWidth(900, 4)).toBe(215)
})

it('720 宽 12 列约 51px', () => {
  expect(columnWidth(720, 12)).toBeCloseTo(51.33, 2)
})

it('clampX 以当前列数为右边界', () => {
  expect(clampX(6, 3, 4)).toBe(1)
  expect(clampX(3, 12, 4)).toBe(0)
})

it('toRenderItems 把宽度钳到当前列数', () => {
  const items: StoredItem[] = [{ i: 'x', cardKey: 'demo.clock', sizeId: 'large', x: 0, y: 0 }]
  expect(toRenderItems(items, [clock], 2)[0].w).toBe(2)
})
```

- [ ] **Step 2: 运行，确认红**

Run: `pnpm exec vitest run src/lib/grid.test.ts`
Expected: FAIL——`columnWidth(900, 4)` 仍按 8 列返回 103.5；`toRenderItems` 的第三参数被忽略，`w` 仍是 3。

- [ ] **Step 3: 实现**

```ts
export function columnWidth(
  gridWidth: number,
  cols = DEFAULT_GRID_COLS,
  marginPx = GRID_MARGIN
): number {
  return (gridWidth - marginPx * (cols + 1)) / cols
}

export function toRenderItems(
  items: StoredItem[],
  cards: CardSpec[],
  cols = DEFAULT_GRID_COLS
): RenderItem[] {
  return items.map((item) => {
    const card = cards.find((c) => c.key === item.cardKey)
    const size = card ? resolveSize(card, item.sizeId) : { id: item.sizeId, w: 1, h: 1 }
    return { i: item.i, x: item.x, y: item.y, w: Math.min(size.w, cols), h: size.h }
  })
}
```

`clampX` 只把默认值改成 `DEFAULT_GRID_COLS`，函数体 `cols - w` 已经是对的。

- [ ] **Step 4: 运行，确认绿**

Run: `pnpm exec vitest run src/lib/grid.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/lib/grid.ts src/lib/grid.test.ts
git commit -m "feat(grid): thread column count through geometry helpers"
```

---

### Task 4: 重排与自愈判定

**Files:**
- Modify: `src/lib/layout-ops.ts:1-31`、`:78-92`
- Test: `src/lib/layout-ops.test.ts`

**Interfaces:**
- Consumes: `DEFAULT_GRID_COLS`、`resolveSize`、`toRenderItems`、`toGridRects`（已有）。
- Produces:
  - `seedItems(cards: CardSpec[], cols = DEFAULT_GRID_COLS): StoredItem[]`
  - `needsReflow(items: StoredItem[], cards: CardSpec[], cols: number): boolean`
  - `reflowItems(items: StoredItem[], cards: CardSpec[], cols: number): StoredItem[]`（返回新数组，不改入参）
  - `findFirstFit(occupied, size, cols = DEFAULT_GRID_COLS)` 签名不变，只保证内部钳制用 `cols`。

- [ ] **Step 1: 写失败测试**

在 `src/lib/layout-ops.test.ts` 追加（顶部补 `needsReflow`、`reflowItems` 到 import）：

```ts
const spec = (key: string, w: number, h: number): CardSpec => ({
  key,
  cardId: key,
  title: key,
  pluginId: 'p',
  pluginName: 'P',
  defaultSizeId: 's',
  sizes: [{ id: 's', w, h }],
})

describe('needsReflow', () => {
  const cards = [spec('a', 2, 2)]

  it('刚好贴右边不算越界', () => {
    expect(needsReflow([{ i: 'a', cardKey: 'a', sizeId: 's', x: 6, y: 0 }], cards, 8)).toBe(false)
  })

  it('x + w 超过列数即要重排', () => {
    expect(needsReflow([{ i: 'a', cardKey: 'a', sizeId: 's', x: 7, y: 0 }], cards, 8)).toBe(true)
    expect(needsReflow([{ i: 'a', cardKey: 'a', sizeId: 's', x: 11, y: 0 }], cards, 8)).toBe(true)
  })

  it('插件已删除的 1×1 卡也要查越界', () => {
    expect(needsReflow([{ i: 'g', cardKey: 'gone', sizeId: 's', x: 8, y: 0 }], cards, 8)).toBe(true)
  })
})

describe('reflowItems', () => {
  it('按阅读顺序重装成新列数', () => {
    const cards = [spec('a', 2, 2), spec('b', 2, 2), spec('c', 1, 1)]
    const items = [
      { i: 'a', cardKey: 'a', sizeId: 's', x: 6, y: 0 },
      { i: 'b', cardKey: 'b', sizeId: 's', x: 8, y: 2 },
      { i: 'c', cardKey: 'c', sizeId: 's', x: 0, y: 5 },
    ]
    expect(reflowItems(items, cards, 4)).toEqual([
      { i: 'a', cardKey: 'a', sizeId: 's', x: 0, y: 0 },
      { i: 'b', cardKey: 'b', sizeId: 's', x: 2, y: 0 },
      { i: 'c', cardKey: 'c', sizeId: 's', x: 0, y: 2 },
    ])
  })

  it('4 列下 3 宽卡仍合法且互不重叠', () => {
    const cards = [spec('a', 3, 3), spec('b', 3, 3), spec('c', 2, 2)]
    const items = [
      { i: 'a', cardKey: 'a', sizeId: 's', x: 5, y: 0 },
      { i: 'b', cardKey: 'b', sizeId: 's', x: 5, y: 3 },
      { i: 'c', cardKey: 'c', sizeId: 's', x: 0, y: 9 },
    ]
    const next = reflowItems(items, cards, 4)

    expect(next).toHaveLength(3)
    expect(next.map((i) => i.i)).toEqual(['a', 'b', 'c'])
    expect(next.every((i) => i.x >= 0 && i.y >= 0)).toBe(true)

    const rects = next.map((i) => {
      const had = cards.find((c) => c.key === i.cardKey)!
      const w = Math.min(had.sizes[0].w, 4)
      return { x: i.x, y: i.y, w, h: had.sizes[0].h }
    })
    for (const r of rects) expect(r.x + r.w).toBeLessThanOrEqual(4)
    for (let a = 0; a < rects.length; a++) {
      for (let b = a + 1; b < rects.length; b++) {
        const p = rects[a]
        const q = rects[b]
        expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h).toBe(false)
      }
    }
  })

  it('不修改入参', () => {
    const cards = [spec('a', 2, 2)]
    const items = [{ i: 'a', cardKey: 'a', sizeId: 's', x: 6, y: 0 }]
    reflowItems(items, cards, 4)
    expect(items[0]).toEqual({ i: 'a', cardKey: 'a', sizeId: 's', x: 6, y: 0 })
  })
})
```

在 `seedItems` describe 里追加：

```ts
it('按给定列数播种：4 列时第 3 张 2 宽卡换行', () => {
  const cards = [spec('a', 2, 2), spec('b', 2, 2), spec('c', 2, 2)]
  expect(seedItems(cards, 4).map((i) => [i.i, i.x, i.y])).toEqual([
    ['inst_seed_0', 0, 0],
    ['inst_seed_1', 2, 0],
    ['inst_seed_2', 0, 2],
  ])
})
```

- [ ] **Step 2: 运行，确认红**

Run: `pnpm exec vitest run src/lib/layout-ops.test.ts`
Expected: FAIL——`needsReflow` / `reflowItems` 未定义；`seedItems(cards, 4)` 忽略第二参数。

- [ ] **Step 3: 实现**

```ts
/**
 * 列数变小后旧坐标失效。按 (y, x) 阅读顺序重装：位置会变，但数量守恒、
 * 不重叠、可测。返回新数组，不改入参。
 */
export function reflowItems(items: StoredItem[], cards: CardSpec[], cols: number): StoredItem[] {
  const ordered = [...items].sort((a, b) => a.y - b.y || a.x - b.x)
  const placed: StoredItem[] = []
  for (const item of ordered) {
    const card = cards.find((c) => c.key === item.cardKey)
    const size = card ? resolveSize(card, item.sizeId) : { id: item.sizeId, w: 1, h: 1 }
    const pos = findFirstFit(
      toGridRects(placed, cards),
      { w: Math.min(size.w, cols), h: size.h },
      cols
    )
    placed.push({ ...item, ...pos })
  }
  return placed
}

/** 任一卡片在当前列数下越界（含插件已删除、按 1×1 算的卡片）就要重排 */
export function needsReflow(items: StoredItem[], cards: CardSpec[], cols: number): boolean {
  return items.some((item) => {
    const card = cards.find((c) => c.key === item.cardKey)
    const w = card ? Math.min(resolveSize(card, item.sizeId).w, cols) : 1
    return item.x < 0 || item.x + w > cols
  })
}
```

`seedItems` 增加第二参数，并把 `findFirstFit(..., cols)` 传下去。

- [ ] **Step 4: 运行，确认绿**

Run: `pnpm exec vitest run src/lib/layout-ops.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/lib/layout-ops.ts src/lib/layout-ops.test.ts
git commit -m "feat(layout): add column reflow and out-of-bounds check"
```

---

### Task 5: 设置页的列数输入

**Files:**
- Modify: `src/windows/settings/PanelPane.vue`

**Interfaces:**
- Consumes: `normalizeCols`（Task 1）、`SettingsPatch['panel']`（Task 2）。
- Produces: 功能面板页新增「列数」输入，值走 `update({ panel: { cols } })`。

- [ ] **Step 1: 改模板与处理函数**

在「卡片透明度」那组之后插入：

```vue
<div class="row">
  <span class="row-label">列数</span>
  <input
    class="dp-number"
    type="number"
    min="4"
    max="12"
    step="1"
    :value="settings.panel.cols"
    @change="onCols"
  />
  <span class="hint">4 – 12</span>
</div>
```

脚本里加 `import { normalizeCols } from '../../lib/grid'` 与：

```ts
/** 空输入不算 0：还原成当前值，不要夹到 4 */
function onCols(event: Event): void {
  const input = event.target as HTMLInputElement
  const raw = input.value.trim()
  const next = raw === '' ? props.settings.panel.cols : normalizeCols(Number(raw))
  input.value = String(next)
  update({ panel: { cols: next } })
}
```

- [ ] **Step 2: 类型检查**

Run: `pnpm exec vue-tsc --noEmit`
Expected: exit 0。

- [ ] **Step 3: 提交**

```bash
git add src/windows/settings/PanelPane.vue
git commit -m "feat(settings): expose panel column count input"
```

---

### Task 6: 面板列数生效、变化重排、加载自愈

**Files:**
- Modify: `src/windows/PanelWindow.vue:51-52`、`:168`、`:259-270`、`:314-344`、`:362-378`、`:420-435`

**Interfaces:**
- Consumes: `DEFAULT_GRID_COLS`、`normalizeCols`（Task 1）、`columnWidth(…, cols)`（Task 3）、`toRenderItems(…, cols)`（Task 3）、`seedItems(…, cols)`、`reflowItems`、`needsReflow`（Task 4）、`settings.panel.cols`（Task 2）。
- Produces: 面板按设置渲染列数；列数变化后重排并落盘一次；启动时越界自愈。

- [ ] **Step 1: 接入 `cols` 状态**

在 `const gridWidth = useGridWidth(canvasEl)` 之后：

```ts
const cols = ref(DEFAULT_GRID_COLS)
const colW = computed(() => columnWidth(gridWidth.value, cols.value))
```

模板 `:col-num="cols"`；`syncLayout()` 改成 `toRenderItems(items.value, cards.value, cols.value)`。

- [ ] **Step 2: 写重排与切换函数**

在 `applyPanelSettings` 之前：

```ts
let reflowing = false

function clearUndo(): void {
  if (undoTimer !== null) {
    window.clearTimeout(undoTimer)
    undoTimer = null
  }
  pendingUndo.value = null
  undoVisible.value = false
}

/** 列数变了就按阅读顺序重装；旧坐标在新网格里没有意义，撤销快照一并作废 */
function reflow(): void {
  const next = reflowItems(items.value, cards.value, cols.value)
  reflowing = true
  items.value = next
  layout.value = toRenderItems(next, cards.value, cols.value)
  clearUndo()
  persist()
  void nextTick(() => {
    reflowing = false
  })
}

function setCols(value: number): void {
  const next = normalizeCols(value)
  if (next === cols.value) return
  cols.value = next
  if (ready && items.value.length > 0) reflow()
}
```

`applyPanelSettings` 末尾追加 `setCols(settings.panel.cols)`。`onLayoutUpdated` 开头改成 `if (!ready || reflowing) return`。

- [ ] **Step 3: 所有落位调用带列数**

- 键盘移动：`Math.min(item.x + dx, cols.value - size.w)`
- `addCard`：`findFirstFit(toGridRects(...), { w: size.w, h: size.h }, cols.value)`
- `onMounted` 两处 `seedItems(cards.value)` → `seedItems(cards.value, cols.value)`
- 读布局成功的 `else` 分支，在 `windows.value = result.windows` 之后：

```ts
if (needsReflow(items.value, cards.value, cols.value)) {
  items.value = reflowItems(items.value, cards.value, cols.value)
  persist()
}
```

判定放在设置、布局、插件清单都就绪之后（此时 `cards.value` 已由 `refreshFromSettings` 填好），否则宽度退化成 1 会漏判。

- [ ] **Step 4: 类型检查与单测**

Run: `pnpm exec vue-tsc --noEmit && pnpm test`
Expected: 类型检查 exit 0；vitest 全绿（此时旧设置页仍在面板内）。

- [ ] **Step 5: 手工验证（`pnpm tauri dev`）**

1. 齿轮 → 功能面板 → 列数 8 改 4 → 返回面板：4 列、卡片按原顺序重排、无重叠。
2. 4 改 12 再改回 8：不丢卡，卡片宽度不越界。
3. 退出重开：仍是最后设置的列数；若手改 `layout.json` 的 `x` 到 11 再启动，面板重排一次并把合法坐标写回。

- [ ] **Step 6: 提交**

```bash
git add src/windows/PanelWindow.vue
git commit -m "feat(panel): apply configurable column count"
```

---

### Task 7: `WindowChrome` 与面板换壳

**Files:**
- Create: `src/components/WindowChrome.vue`
- Modify: `src/styles/controls.css`
- Modify: `src/styles/tokens.css`
- Modify: `src/windows/PanelWindow.vue:1-123`、`:575-640`

**Interfaces:**
- Produces: `WindowChrome`（props `title: string`；emits `close`；插槽 `toolbar` / 默认）；全局类 `.dp-icon-btn`（`is-text` 修饰符）。
- Consumes: 无（不 import Tauri / 服务层）。

- [ ] **Step 1: 新建外壳组件**

```vue
<template>
  <div class="window-frame">
    <header class="window-bar" data-tauri-drag-region>
      <span class="window-title" data-tauri-drag-region>{{ title }}</span>
      <div class="window-toolbar"><slot name="toolbar" /></div>
      <button type="button" class="dp-icon-btn window-close" aria-label="关闭" @click="emit('close')">
        ×
      </button>
    </header>
    <main class="window-body"><slot /></main>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
</script>

<style scoped>
.window-frame {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--dp-color-surface);
  color: var(--dp-color-on-surface);
  box-shadow: inset 0 0 0 1px var(--dp-color-outline-variant);
  overflow: hidden;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
}
.window-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  flex: 0 0 40px;
  padding: 0 8px 0 16px;
  user-select: none;
  -webkit-user-select: none;
}
.window-title {
  font-size: 13px;
  font-weight: 600;
}
.window-toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
}
.window-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
</style>
```

`.window-body` 不设 `overflow`、不定位：面板里的抽屉与撤销条还是 `position: absolute`，会以 `.window-frame` 为参照，继续落在标题栏下方。

- [ ] **Step 2: 全局按钮样式**

`src/styles/controls.css` 末尾追加：

```css
.dp-icon-btn {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: var(--dp-shape-radius-sm, 8px);
  background: transparent;
  color: var(--dp-color-on-surface-variant, #5f6b7a);
  font-size: 15px;
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease;
}

.dp-icon-btn:hover {
  background: var(--dp-color-surface-container-high, #e9eef6);
  color: var(--dp-color-on-surface, #10161e);
}

.dp-icon-btn.is-text {
  width: auto;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 600;
}
```

`src/styles/tokens.css` 顶部（box-sizing 规则之后）加窗口基线重置，供所有 webview 共用：

```css
html,
body,
#app {
  margin: 0;
  height: 100%;
  overflow: hidden;
}
```

- [ ] **Step 3: 面板换壳（保留设置路由）**

模板：

```vue
<template>
  <SettingsPage v-if="route === 'settings'" @back="go('panel')" />
  <WindowChrome
    v-else
    :title="editing ? '编辑布局 · 完成' : 'DesktopPet'"
    @close="hide"
  >
    <template #toolbar>
      <button class="dp-icon-btn" aria-label="添加卡片" data-testid="add-card" @click="drawerOpen = true">
        ＋
      </button>
      <button
        class="dp-icon-btn"
        :class="{ 'is-text': editing }"
        :aria-label="editing ? '完成编辑' : '编辑布局'"
        data-testid="edit-layout"
        @click="toggleEditing"
      >
        {{ editing ? '完成' : '✎' }}
      </button>
      <button class="dp-icon-btn" aria-label="设置" data-testid="open-settings" @click="go('settings')">
        ⚙
      </button>
    </template>

    <div v-if="notice" class="dp-notice">…原样…</div>
    <main class="panel-content" …>…原样…</main>
    <AddCardDrawer … />
    <UndoBar … />
  </WindowChrome>
</template>
```

脚本 import `WindowChrome`。删除 `.panel-root`、`.panel-header`、`.panel-title`、`.panel-actions`、`.icon-btn`、`.icon-btn.is-text`、`.icon-btn:hover` 与 `html, body, #app` 那段样式（重置已移到 `tokens.css`）；其余 `.dp-notice`、`.panel-content`、`.panel-canvas` 等保持。

- [ ] **Step 4: 类型检查与单测**

Run: `pnpm exec vue-tsc --noEmit && pnpm test`
Expected: 全绿。

- [ ] **Step 5: 手工验证**

面板外观与改动前一致：标题可拖动、四个按钮尺寸 28×28、hover 有底色、1px 内描边、抽屉仍从标题栏下沿开始、撤销条贴底居中。

- [ ] **Step 6: 提交**

```bash
git add src/components/WindowChrome.vue src/styles/controls.css src/styles/tokens.css src/windows/PanelWindow.vue
git commit -m "refactor(panel): extract shared window chrome"
```

---

### Task 8: Rust 摆位纯函数

**Files:**
- Modify: `src-tauri/src/lifecycle.rs`
- Test: `src-tauri/src/lifecycle.rs`（内联 `#[cfg(test)]`）

**Interfaces:**
- Produces: `Rect { x: i32, y: i32, w: u32, h: u32 }`、`SETTINGS_GAP: i32 = 12`、`place_beside(panel: Rect, size: (u32, u32), work: Rect, gap: i32) -> (i32, i32)`（物理像素）。

- [ ] **Step 1: 写失败测试**

在 `lifecycle.rs` 的 tests 模块追加：

```rust
fn rect(x: i32, y: i32, w: u32, h: u32) -> Rect {
    Rect { x, y, w, h }
}

#[test]
fn settings_sits_right_of_panel_when_there_is_room() {
    let work = rect(0, 0, 2560, 1440);
    let panel = rect(270, 100, 900, 640);
    assert_eq!(place_beside(panel, (720, 640), work, 12), (1182, 100));
}

#[test]
fn settings_moves_left_when_right_side_is_full() {
    let work = rect(0, 0, 2560, 1440);
    let panel = rect(1400, 100, 900, 640);
    assert_eq!(place_beside(panel, (720, 640), work, 12), (668, 100));
}

#[test]
fn settings_pins_to_right_edge_when_neither_side_fits() {
    let work = rect(0, 0, 1440, 900);
    let panel = rect(270, 100, 900, 640);
    assert_eq!(place_beside(panel, (720, 640), work, 12), (720, 100));
}

#[test]
fn settings_pins_to_the_roomier_side() {
    let work = rect(0, 0, 1440, 900);
    let panel = rect(540, 100, 900, 640);
    assert_eq!(place_beside(panel, (720, 640), work, 12), (0, 100));
}

#[test]
fn settings_vertical_position_is_clamped_into_work_area() {
    let work = rect(0, 0, 2560, 900);
    let panel = rect(270, 700, 900, 640);
    assert_eq!(place_beside(panel, (720, 640), work, 12).1, 260);
}

#[test]
fn oversized_settings_window_sticks_to_work_area_origin() {
    let work = rect(0, 0, 600, 500);
    let panel = rect(0, 0, 600, 500);
    assert_eq!(place_beside(panel, (720, 640), work, 12), (0, 0));
}
```

- [ ] **Step 2: 运行，确认红**

Run: `cargo test --manifest-path src-tauri/Cargo.toml lifecycle`
Expected: 编译失败——`Rect` / `place_beside` 未定义。

- [ ] **Step 3: 实现**

`lifecycle.rs` 顶部：

```rust
/// 物理像素矩形。面板外框与工作区坐标都是物理像素，摆位全程不换算成逻辑像素。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: u32,
    pub h: u32,
}

pub const SETTINGS_GAP: i32 = 12;

/// 设置窗摆位：右侧 → 左侧 → 两侧都不够就钳到空闲更大那侧的工作区边缘。
/// 允许压住面板一半——另一半仍可见，改主题/列数时还能实时预览。
pub fn place_beside(panel: Rect, size: (u32, u32), work: Rect, gap: i32) -> (i32, i32) {
    let (w, h) = (size.0 as i32, size.1 as i32);
    let work_right = work.x + work.w as i32;
    let work_bottom = work.y + work.h as i32;
    let panel_right = panel.x + panel.w as i32;
    let y = panel.y.clamp(work.y, (work_bottom - h).max(work.y));

    let right = panel_right + gap;
    if right + w <= work_right {
        return (right, y);
    }

    let left = panel.x - gap - w;
    if left >= work.x {
        return (left, y);
    }

    let right_free = work_right - panel_right;
    let left_free = panel.x - work.x;
    let x = if right_free >= left_free {
        work_right - w
    } else {
        work.x
    };
    (x.max(work.x), y)
}
```

- [ ] **Step 4: 运行，确认绿**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: 全部通过（含原有 60 条）。

- [ ] **Step 5: 提交**

```bash
git add src-tauri/src/lifecycle.rs
git commit -m "feat(lifecycle): add settings window placement math"
```

---

### Task 9: 设置搬进独立窗口（Rust 建窗 + 前端挂载）

**Files:**
- Modify: `src-tauri/src/lifecycle.rs`（`open_settings`、`close_settings`、`close_panel`）
- Modify: `src-tauri/src/lib.rs:26-53`
- Modify: `src-tauri/capabilities/default.json`
- Create: `src/windows/SettingsWindow.vue`
- Modify: `src/main.ts:10-41`
- Modify: `src/windows/settings/SettingsPage.vue:1-8`、`:66`、`:82-104`
- Modify: `src/windows/PanelWindow.vue`（删路由、齿轮改 `invoke`）
- Delete: `src/lib/route.ts`、`src/lib/route.test.ts`

**Interfaces:**
- Consumes: `place_beside`、`Rect`、`SETTINGS_GAP`（Task 8）、`WindowChrome`（Task 7）。
- Produces: Tauri 命令 `open_settings`；窗口标签 `settings`；`SettingsWindow.vue`。

- [ ] **Step 1: Rust 命令与建窗**

`lifecycle.rs` 的 import 改成 `use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};`——`Emitter` 不再需要（原来的 `dp://open-settings` 广播随内嵌设置页一起删除）。

常量：

```rust
const SETTINGS_LABEL: &str = "settings";
const SETTINGS_WIDTH: f64 = 720.0;
const SETTINGS_HEIGHT: f64 = 640.0;
const SETTINGS_MIN_WIDTH: f64 = 600.0;
const SETTINGS_MIN_HEIGHT: f64 = 520.0;
```

把原来的 `pub fn open_settings(app: &AppHandle)` 改名为 `open_settings_window`，并补建窗与坐标换算：

```rust
fn settings_position(app: &AppHandle) -> Option<(i32, i32)> {
    let panel = app.get_webview_window("panel")?;
    let position = panel.outer_position().ok()?;
    let size = panel.outer_size().ok()?;
    let monitor = panel.current_monitor().ok().flatten()?;
    let work = monitor.work_area();
    let scale = panel.scale_factor().ok()?;

    Some(place_beside(
        Rect { x: position.x, y: position.y, w: size.width, h: size.height },
        (
            (SETTINGS_WIDTH * scale).round() as u32,
            (SETTINGS_HEIGHT * scale).round() as u32,
        ),
        Rect { x: work.position.x, y: work.position.y, w: work.size.width, h: work.size.height },
        SETTINGS_GAP,
    ))
}

/// 托盘与齿轮共用：打开或聚焦独立设置窗。关闭即销毁，下次重新建。
pub fn open_settings_window(app: &AppHandle) {
    show_panel(app);

    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }

    let created = WebviewWindowBuilder::new(app, SETTINGS_LABEL, WebviewUrl::App("index.html".into()))
        .title("设置")
        .inner_size(SETTINGS_WIDTH, SETTINGS_HEIGHT)
        .min_inner_size(SETTINGS_MIN_WIDTH, SETTINGS_MIN_HEIGHT)
        .decorations(false)
        .resizable(true)
        .build();

    match created {
        Ok(window) => {
            // 建出来先按面板位置摆；没有可用显示器信息就交给系统默认位置
            if let Some((x, y)) = settings_position(app) {
                let _ = window.set_position(PhysicalPosition::new(x, y));
            }
        }
        Err(err) => eprintln!("创建设置窗口失败: {err}"),
    }
}

#[tauri::command]
pub fn open_settings(app: AppHandle) {
    open_settings_window(&app);
}

pub fn close_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        let _ = window.close();
    }
}
```

托盘映射改成 `Some(MenuAction::OpenSettings) => open_settings_window(app),`。`close_panel` 的隐藏分支在 `panel.hide()` 之前调用 `close_settings(&app)`。`lib.rs` 的 `generate_handler!` 加 `lifecycle::open_settings,`。

- [ ] **Step 2: capability 补标签与关闭权限**

`src-tauri/capabilities/default.json`：`windows` 改成 `["pet", "panel", "settings"]`；`permissions` 追加 `"core:window:allow-close"`。

- [ ] **Step 3: 前端设置窗口**

`src/windows/SettingsWindow.vue`：

```vue
<template>
  <WindowChrome title="设置" @close="close">
    <SettingsPage />
  </WindowChrome>
</template>

<script setup lang="ts">
import { getCurrentWindow } from '@tauri-apps/api/window'
import WindowChrome from '../components/WindowChrome.vue'
import SettingsPage from './settings/SettingsPage.vue'

function close(): void {
  void getCurrentWindow().close()
}
</script>
```

`src/main.ts`：import `SettingsWindow from './windows/SettingsWindow.vue'`，在 pet 分支之后加：

```ts
} else if (label === 'settings') {
  createApp(SettingsWindow).mount('#app')
}
```

顺序必须在 `cardInstanceId` 之前，`settings` 不是 `card-` 前缀。

`SettingsPage.vue`：删除 `<header class="settings-header">…</header>` 整块、`const emit = defineEmits<{ back: [] }>()`、以及 `.settings-header`、`.settings-title`、`.icon-btn` 三段样式；保留根、body、nav、pane。

- [ ] **Step 4: 面板删掉内嵌设置**

`PanelWindow.vue`：

- 删 `SettingsPage` import、`parseRoute/toHash`、`Route`、`route` ref、`go()`、`onHashChange()`、`unlistenOpenSettings`、`dp://open-settings` 监听、`hashchange` 的 add/remove、模板里的 `v-if="route === 'settings'"` 与 `<WindowChrome v-else>` 的 `v-else`（Task 7 之后的结构）。
- 齿轮改成 `@click="openSettings"`；新增：

```ts
function openSettings(): void {
  void invoke('open_settings').catch((err) => console.error('打开设置失败', err))
}
```

- 删除 `src/lib/route.ts` 与 `src/lib/route.test.ts`。

- [ ] **Step 5: 全量检查**

Run: `pnpm exec vue-tsc --noEmit && pnpm test && cargo test --manifest-path src-tauri/Cargo.toml`
Expected: 类型检查 exit 0；vitest 全绿（无 `route.test.ts`）；cargo 全绿。

- [ ] **Step 6: 手工验证（`pnpm tauri dev`）**

1. 齿轮打开独立设置窗：面板原地可见，设置窗贴在面板旁（1440 屏会贴右边缘压住面板右半，左半仍可预览）。
2. 再点齿轮只聚焦，不出现第二个窗。
3. 设置窗 × 能关（`allow-close` 生效）；关闭后再点齿轮重新创建。
4. 设置窗里改浅色 `primary`：两窗一起变。
5. 设置窗里改列数：面板即时重排，设置窗不抖。
6. 面板按「隐藏」关闭：设置窗一起消失；托盘「设置」能重新打开。
7. 设置页没有返回箭头，标题栏来自 `WindowChrome`。

- [ ] **Step 7: 提交**

```bash
git add src-tauri/src/lifecycle.rs src-tauri/src/lib.rs src-tauri/capabilities/default.json src/windows/SettingsWindow.vue src/main.ts src/windows/settings/SettingsPage.vue src/windows/PanelWindow.vue
git rm src/lib/route.ts src/lib/route.test.ts
git commit -m "feat(settings): move settings into its own window"
```

---

### Task 10: 卡片窗口权限修复

**Files:**
- Modify: `src-tauri/capabilities/default.json`

**Interfaces:**
- Consumes: 现有 `src/services/card-windows.ts` 的前端 `new WebviewWindow()`（不改代码）。
- Produces: `card-*` 标签进入 capability；`core:webview:allow-create-webview-window` 允许前端创建窗口。

- [ ] **Step 1: 改 capability**

`windows` 改成 `["pet", "panel", "settings", "card-*"]`；`permissions` 追加 `"core:webview:allow-create-webview-window"`。

- [ ] **Step 2: 手工验证（`pnpm tauri dev`）**

1. 打开一张声明了 `window` 的卡片（展开）：组件窗口能建出来，内容加载正常。
2. 在组件窗口里触发一次宿主调用（例如插件存储读写 / 拖动后几何记忆落盘），确认 `invoke` 不被拒，终端无 `not allowed` 报错。
3. 关闭组件窗口，再展开一次：能重新建出来（权限没把创建缓存成一次性）。

- [ ] **Step 3: 提交**

```bash
git add src-tauri/capabilities/default.json
git commit -m "fix(capabilities): allow runtime card windows"
```

---

## Self-Review

**Spec coverage：**

- 设计 §1（`panel.cols` 字段与归一化）→ Task 2。
- §2（`DEFAULT_GRID_COLS` / `CARD_CONTENT_COLS` / `columnWidth` / `clampX` / `toRenderItems` / `reflowItems` / `needsReflow`）→ Task 1、3、4。
- §3（面板读列数、重排、自愈、撤销清空、`reflowing`、调用点带 `cols`）→ Task 6。
- §4（Rust `open_settings`、建窗参数、`place_beside`、托盘、关闭联动、`main.ts`、删路由）→ Task 8、9。
- §5（`SettingsWindow.vue`）→ Task 9。
- §6（`WindowChrome` 结构、`.dp-icon-btn`、面板注入工具栏、设置页去头）→ Task 7、9。
- §7（`settings` / `card-*` 标签、`allow-close`、`allow-create-webview-window`）→ Task 9、10。
- §8（实时预览链路）→ Task 6 的广播重读 + Task 9 的跨窗验证。
- 测试清单（grid / layout-ops / settings / Rust 摆位、删 route.test）→ Task 1–4、8、9。
- 手工验收 11 条 → Task 6（1、2、10）、Task 9（3–8、11）、Task 10（9）。

**类型与命名一致性：** `cols` 全程是数字；`DEFAULT_GRID_COLS` / `CARD_CONTENT_COLS` / `normalizeCols` / `reflowItems` / `needsReflow` / `place_beside` / `open_settings_window` / `close_settings` 在各任务里同名同参。`open_settings` 只作为 Tauri 命令名，内部函数是 `open_settings_window`。

**Review Focus 的测试落点：** 宽卡越界（Task 3 的 `toRenderItems`、Task 4 的 3 宽卡重排）、重排守恒（Task 4）、启动自愈（Task 4 判定 + Task 6 手工）、设置窗权限（Task 9 手工）、设置窗残留（Task 9 的 `close_settings` + 手工）。
