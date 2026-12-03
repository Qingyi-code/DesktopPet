# M3 面板与网格布局 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 M1 那个空白面板做成真正的网格画布——8 列正方形单元格、卡片外框由宿主绘制、编辑态可拖动与切档、删除可撤销、布局写进 `layout.json` 并在重启后原样还原。

**Architecture:** 布局在内存里有两副面孔：**存储态** `{ i, sizeId, x, y }`（不存像素尺寸）与**渲染态** `{ i, x, y, w, h }`（`grid-layout-plus` 要的格式），两者靠 `sizeId` 查档位表互转。几何换算、落位搜索、删除撤销全部抽成纯函数先测，组件只做接线。持久化经 Rust 原子写落到 `<appData>/DesktopPet/layout.json`。

**Tech Stack:** Tauri 2.x（Rust）、Vue 3 + TS、`grid-layout-plus@1.1.1`、Vitest、pnpm。

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-pet-design.md`（§8.3、§8.3.1、§8.3.2、§8.9、§9、§10 M3）

## Global Constraints

- 网格 `cols: 8`、`margin: 8`、`responsive: false`。
- `rowHeight` 不是常数，等于当前列宽；由 `ResizeObserver` 量出容器宽度后写回。
- 列宽公式：`colW = (容器宽 - margin × (cols + 1)) / cols`；900 宽面板时 `colW = 103.5`。
- 卡片外框**纯色填充、无边框、无阴影、无渐变**；层次靠 `surface-container-*` 明度阶梯。
- 浏览态卡片不可拖不可改尺寸；编辑态整卡可拖、内容层 `pointer-events: none` + `opacity: 0.55`。
- 尺寸只在作者给的档位间切换，**没有拉伸手柄**。
- 存储态**不存 `w`/`h`**；`sizeId` 在档位表里找不到时回落 `defaultSize` 并记 warning。
- `layout.json` 走 Rust 原子写（临时文件 + rename）。
- 纵向滚动，不做横向滚动；拖动期间锁滚动。
- 删除立即生效不弹确认，底部出现 5 秒撤销条。

**本计划不包含**：插件加载与真实清单（M4，本计划用宿主内置的假卡片目录）、卡片加载失败/空卡片的占位与重试按钮（M4，没有插件就没有失败态）、主题切换与设置页（M6）、卡片内插件渲染（M4）、storage 服务（M5）、位置记忆（M6）。

## Review Focus

1. **面板被拉宽或缩窄** —— 单元格应等比变化且卡片不溢出，布局不能错乱。用固定 `rowHeight` 会在 1200 宽时留下缝隙、在 720 宽时让卡片重叠。
2. **窗口缩到最小 720×480** —— 列宽降到 81，1×1 卡片内容区只剩 61×61，卡片内容必须能优雅截断而不是撑破外框。
3. **编辑态拖动卡片到网格底部之外** —— 应当能继续向下拖并触发滚动，而不是卡在可视区边界。
4. **撤销条还在的 5 秒内再删一张** —— 撤销只能回滚最近一张，不能把上一张也复活，也不能重复插入同一个 `instanceId`。
5. **`layout.json` 被手工改坏或写到一半断电** —— 应当回落成空布局并提示，不能白屏，也不能丢掉整个文件。

---

### Task 1: 设计 token 与面板骨架

**Files:**
- Create: `src/styles/tokens.css`
- Modify: `src/windows/PanelWindow.vue`
- Modify: `src/main.ts`（引入 tokens.css）

**Interfaces:**
- Produces: 全局 CSS 变量 `--dp-color-surface`、`--dp-color-surface-container{,-low,-high,-highest}`、`--dp-color-on-surface`、`--dp-color-on-surface-variant`、`--dp-color-outline`、`--dp-color-outline-variant`、`--dp-color-primary`、`--dp-color-error`、`--dp-shape-radius{sm,md,lg}`。
- Produces: `PanelWindow.vue` 的三个 DOM 锚点，后续 task 依赖它们的选择器：`.panel-header`（标题栏）、`.panel-content`（滚动容器）、`.panel-canvas`（网格挂载点）。
- Produces: 布局常量 `GRID_COLS = 8`、`GRID_MARGIN = 8` 在 `src/lib/grid.ts`（Task 2 建立），本 task 先不建。

- [ ] **Step 1: 从演示稿搬 token**

`demo/panel-grid.html` 第 33–56 行已经有配好的明色一套。把下面这些搬进 `src/styles/tokens.css`，**只搬值，不搬 `data-theme` 机制**——主题切换是 M6 的事，M3 固定浅色：

```css
:root {
  --dp-color-primary: #0B57D0;
  --dp-color-on-primary: #FFFFFF;
  --dp-color-surface: #FBFCFF;
  --dp-color-on-surface: #10161E;
  --dp-color-on-surface-variant: #5F6B7A;
  --dp-color-surface-container-lowest: #FFFFFF;
  --dp-color-surface-container-low: #F7F9FC;
  --dp-color-surface-container: #F1F4F9;
  --dp-color-surface-container-high: #E9EEF6;
  --dp-color-surface-container-highest: #E1E8F2;
  --dp-color-outline: #78838F;
  --dp-color-outline-variant: #C9D2DE;
  --dp-color-error: #B3261E;
  --dp-shape-radius-sm: 8px;
  --dp-shape-radius-md: 14px;
  --dp-shape-radius-lg: 20px;
}
```

变量名与 spec §8.7 的 token 命名一致，M6 只换值的来源，不改变量名——所以这里的名字不要自己发明简写。

- [ ] **Step 2: 引入 token**

`src/main.ts` 第一行加：

```ts
import './styles/tokens.css'
```

- [ ] **Step 3: 重写面板骨架**

`PanelWindow.vue` 的 template 改为三段：标题栏、滚动容器、画布。按钮先只渲染不接线，`＋` 与齿轮在 M6/M4 之前先留空。

```vue
<template>
  <div class="panel-root">
    <header class="panel-header" data-tauri-drag-region>
      <span class="panel-title" data-tauri-drag-region>DesktopPet</span>
      <div class="panel-actions">
        <button class="icon-btn" aria-label="添加卡片" data-testid="add-card">＋</button>
        <button class="icon-btn" aria-label="编辑布局" data-testid="edit-layout">✎</button>
        <button class="icon-btn" aria-label="设置" data-testid="open-settings">⚙</button>
        <button class="icon-btn" aria-label="关闭" @click="hide">×</button>
      </div>
    </header>
    <main class="panel-content" ref="scrollEl">
      <div class="panel-canvas"></div>
    </main>
  </div>
</template>
```

样式要点（`<style>` 里写，不用 scoped——两个窗口各自独立 webview，没有泄漏风险）：

- `.panel-root`：`height: 100vh`、`display: flex`、`flex-direction: column`、`background: var(--dp-color-surface)`。
- `.panel-header`：`height: 40px`、`flex: 0 0 40px`、`padding: 0 8px 0 16px`、`display: flex`、`align-items: center`、`justify-content: space-between`。
- `.panel-content`：`flex: 1`、`overflow-y: auto`、`overscroll-behavior: contain`。
- 滚动条：`width: 6px`，滑块 `background: var(--dp-color-outline)`，hover 时改 `var(--dp-color-on-surface-variant)`，**不做悬浮自动隐藏**——桌宠面板需要一眼看出"下面还有东西"。用 `::-webkit-scrollbar` 与 `::-webkit-scrollbar-thumb`，不加 `scrollbar-width: thin`（WebKitGTK 2.40 对它的支持不一致）。
- `.panel-canvas`：`padding: 8px`（这就是网格的 `margin`，两边必须相等）。
- `.icon-btn`：28×28、`border: 0`、`border-radius: 8px`、`background: transparent`、`color: var(--dp-color-on-surface-variant)`，hover 时 `background: var(--dp-color-surface-container-high)`。

`.panel-header` 用 40px 而不是 M1 的 36px——多了三个按钮，36 会挤。

- [ ] **Step 4: 确认骨架不倒**

Run: `pnpm build`

Expected: 通过，无 TS 错误。

- [ ] **Step 5: 肉眼确认**

Run: `pnpm tauri dev`，点宠物打开面板。

Expected: 面板顶部有一条 40px 的标题栏，右侧四个图标按钮，下方是空白内容区，背景是 `#FBFCFF`。拖标题栏能移动窗口，点 `×` 隐藏。

- [ ] **Step 6: 提交**

```bash
git add src/styles/tokens.css src/main.ts src/windows/PanelWindow.vue
git commit -m "feat: add design tokens and panel shell with header actions"
```

---

### Task 2: 网格几何与布局转换

**Files:**
- Create: `src/lib/grid.ts`
- Test: `src/lib/grid.test.ts`

**Interfaces:**
- Consumes: 无。
- Produces:
  ```ts
  export const GRID_COLS = 8
  export const GRID_MARGIN = 8

  export interface SizeSpec { id: string; w: number; h: number; label?: string }
  export interface CardSpec {
    key: string
    title: string
    defaultSizeId: string
    sizes: SizeSpec[]
  }
  /** 存储态：只有档位和格坐标，没有像素 */
  export interface StoredItem { i: string; cardKey: string; sizeId: string; x: number; y: number }
  /** 渲染态：grid-layout-plus 要的格式 */
  export interface RenderItem { i: string; x: number; y: number; w: number; h: number }
  export interface GridRect { x: number; y: number; w: number; h: number }

  /** 入参是网格可用宽度（.panel-canvas 的 contentRect.width，已排除左右各 margin 的外边距） */
  export function columnWidth(gridWidth: number, cols?: number, marginPx?: number): number
  export function resolveSize(card: CardSpec, sizeId: string): SizeSpec
  export function toRenderItems(items: StoredItem[], cards: CardSpec[]): RenderItem[]
  export function fromRenderItems(render: RenderItem[], items: StoredItem[]): StoredItem[]
  ```

- [ ] **Step 1: 写失败测试**

`src/lib/grid.test.ts`：

```ts
import { describe, it, expect } from 'vitest'
import {
  columnWidth,
  resolveSize,
  toRenderItems,
  fromRenderItems,
  GRID_MARGIN,
  type CardSpec,
  type StoredItem,
} from './grid'

const clock: CardSpec = {
  key: 'demo.clock',
  title: '时钟',
  defaultSizeId: 'medium',
  sizes: [
    { id: 'small', w: 1, h: 1 },
    { id: 'medium', w: 2, h: 2 },
    { id: 'large', w: 3, h: 3 },
  ],
}

// 面板宽度减去左右各一个外边距，才是网格可用宽度
const gridWidthOf = (panelWidth: number) => panelWidth - GRID_MARGIN * 2

describe('columnWidth', () => {
  it('900 宽面板算出 103.5', () => {
    expect(columnWidth(gridWidthOf(900))).toBe(103.5)
  })

  it('1200 宽面板算出 141', () => {
    expect(columnWidth(gridWidthOf(1200))).toBe(141)
  })

  it('最小宽度 720 时算出 81', () => {
    expect(columnWidth(gridWidthOf(720))).toBe(81)
  })
})

describe('resolveSize', () => {
  it('给已知档位就返回该档位', () => {
    expect(resolveSize(clock, 'small')).toEqual({ id: 'small', w: 1, h: 1 })
  })

  it('档位被插件删掉时回落默认档', () => {
    expect(resolveSize(clock, 'gone')).toEqual({ id: 'medium', w: 2, h: 2 })
  })
})

describe('toRenderItems', () => {
  it('按 sizeId 查出像素格数', () => {
    const items: StoredItem[] = [{ i: 'inst_1', cardKey: 'demo.clock', sizeId: 'small', x: 0, y: 0 }]
    expect(toRenderItems(items, [clock])).toEqual([{ i: 'inst_1', x: 0, y: 0, w: 1, h: 1 }])
  })

  it('找不到卡片定义时按 1×1 渲染而不是崩掉', () => {
    const items: StoredItem[] = [{ i: 'inst_9', cardKey: 'demo.gone', sizeId: 'small', x: 2, y: 3 }]
    expect(toRenderItems(items, [clock])).toEqual([{ i: 'inst_9', x: 2, y: 3, w: 1, h: 1 }])
  })
})

describe('fromRenderItems', () => {
  it('保留卡片与档位，只更新坐标', () => {
    const items: StoredItem[] = [{ i: 'inst_1', cardKey: 'demo.clock', sizeId: 'small', x: 0, y: 0 }]
    const render = [{ i: 'inst_1', x: 4, y: 7, w: 1, h: 1 }]
    expect(fromRenderItems(render, items)).toEqual([
      { i: 'inst_1', cardKey: 'demo.clock', sizeId: 'small', x: 4, y: 7 },
    ])
  })

  it('渲染态里多出来的条目被忽略', () => {
    const items: StoredItem[] = [{ i: 'inst_1', cardKey: 'demo.clock', sizeId: 'small', x: 0, y: 0 }]
    const render = [
      { i: 'inst_1', x: 1, y: 1, w: 1, h: 1 },
      { i: 'inst_ghost', x: 2, y: 2, w: 1, h: 1 },
    ]
    expect(fromRenderItems(render, items)).toHaveLength(1)
  })
})
```

三条期望值的手算过程（`gridWidth = 面板宽 - 16`，列间间距共 `8 × 7 = 56`）：

- 900 → gridWidth 884 → `(884 - 56) / 8 = 103.5`
- 1200 → gridWidth 1184 → `(1184 - 56) / 8 = 141`
- 720 → gridWidth 704 → `(704 - 56) / 8 = 81`

自洽性检查：`8 × 103.5 + 7 × 8 = 828 + 56 = 884`。**不要把左右外边距算两遍**——`.panel-canvas` 的 `padding: 8px` 已经承担了外边距，所以进入公式的只有列间间距。

- [ ] **Step 2: 运行确认失败**

Run: `pnpm test`

Expected: FAIL，`Failed to resolve import "./grid"`。

- [ ] **Step 3: 实现**

`src/lib/grid.ts` 里四个导出：

- `columnWidth(gridWidth, cols = GRID_COLS, marginPx = GRID_MARGIN)` → `(gridWidth - marginPx * (cols - 1)) / cols`。
- `resolveSize(card, sizeId)` → 命中返回该项，否则返回 `sizes` 里 `id === card.defaultSizeId` 的项，再否则返回 `sizes[0]`（插件把默认档也删了时不能崩）。
- `toRenderItems(items, cards)` → 对每项按 `cardKey` 找卡片，`resolveSize` 得到 `w`/`h`；找不到卡片时用 `{ w: 1, h: 1 }`。
- `fromRenderItems(render, items)` → 以 `items` 为准逐个到 `render` 里按 `i` 找坐标，找不到就保留原坐标；`render` 里多出的条目丢弃。

`COLUMN_GAP` 的语义：`marginPx` 同时是列间距和外边距，所以容器总宽 = `cols × colW + (cols + 1) × margin`。

- [ ] **Step 4: 运行确认通过**

Run: `pnpm test`

Expected: PASS，新增 9 个用例全绿。

- [ ] **Step 5: 提交**

```bash
git add src/lib/grid.ts src/lib/grid.test.ts
git commit -m "feat: add grid geometry and layout conversion helpers"
```

---

### Task 3: 落位搜索与删除撤销

**Files:**
- Create: `src/lib/layout-ops.ts`
- Test: `src/lib/layout-ops.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `GridRect`、`StoredItem`、`CardSpec`、`GRID_COLS`。
- Produces:
  ```ts
  export function findFirstFit(occupied: GridRect[], size: { w: number; h: number }, cols?: number): { x: number; y: number }
  export function removeItem(items: StoredItem[], instanceId: string): StoredItem[]
  export function insertItem(items: StoredItem[], item: StoredItem): StoredItem[]
  export function maxBottom(items: StoredItem[], cards: CardSpec[]): number
  export function seedItems(cards: CardSpec[]): StoredItem[]
  ```

- [ ] **Step 1: 写失败测试**

`src/lib/layout-ops.test.ts`：

```ts
import { describe, it, expect } from 'vitest'
import { findFirstFit, removeItem, insertItem, maxBottom } from './layout-ops'

const r = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })

describe('findFirstFit', () => {
  it('空网格落在左上角', () => {
    expect(findFirstFit([], { w: 2, h: 2 })).toEqual({ x: 0, y: 0 })
  })

  it('跳过左上角已有的 2×2', () => {
    expect(findFirstFit([r(0, 0, 2, 2)], { w: 2, h: 2 })).toEqual({ x: 2, y: 0 })
  })

  it('一整行占满后换到下一行', () => {
    const full = [r(0, 0, 8, 1)]
    expect(findFirstFit(full, { w: 2, h: 1 })).toEqual({ x: 0, y: 1 })
  })

  it('放不下时追加到最底部的下一行', () => {
    const stacked = [r(0, 0, 8, 3)]
    expect(findFirstFit(stacked, { w: 8, h: 2 })).toEqual({ x: 0, y: 3 })
  })

  it('宽度超过 8 列时夹到 8', () => {
    expect(findFirstFit([], { w: 12, h: 1 })).toEqual({ x: 0, y: 0 })
  })
})

describe('removeItem / insertItem', () => {
  const a = { i: 'a', cardKey: 'k', sizeId: 's', x: 0, y: 0 }
  const b = { i: 'b', cardKey: 'k', sizeId: 's', x: 1, y: 0 }

  it('删除只移除目标实例', () => {
    expect(removeItem([a, b], 'a')).toEqual([b])
  })

  it('撤销插回原位而不是追加到末尾', () => {
    expect(insertItem([b], a)).toEqual([a, b])
  })

  it('重复插入同一实例不会产生两份', () => {
    expect(insertItem([a, b], a)).toHaveLength(2)
  })
})

describe('maxBottom', () => {
  it('返回所有卡片占据的最低行', () => {
    const cards = [{ key: 'k', title: 'K', defaultSizeId: 's', sizes: [{ id: 's', w: 2, h: 3 }] }]
    const items = [
      { i: 'a', cardKey: 'k', sizeId: 's', x: 0, y: 0 },
      { i: 'b', cardKey: 'k', sizeId: 's', x: 2, y: 4 },
    ]
    expect(maxBottom(items, cards)).toBe(7)
  })
})

describe('seedItems', () => {
  const cards = [
    { key: 'a', title: 'A', defaultSizeId: 's', sizes: [{ id: 's', w: 2, h: 2 }] },
    { key: 'b', title: 'B', defaultSizeId: 's', sizes: [{ id: 's', w: 2, h: 1 }] },
    { key: 'c', title: 'C', defaultSizeId: 's', sizes: [{ id: 's', w: 1, h: 1 }] },
  ]

  it('每个卡片一张，id 唯一且互不重叠', () => {
    const items = seedItems(cards)
    expect(items).toHaveLength(3)
    expect(new Set(items.map(i => i.i)).size).toBe(3)

    const rects = items.map(i => {
      const spec = cards.find(c => c.key === i.cardKey)!.sizes[0]
      return { x: i.x, y: i.y, w: spec.w, h: spec.h }
    })
    for (let a = 0; a < rects.length; a++) {
      for (let b = a + 1; b < rects.length; b++) {
        const p = rects[a]
        const q = rects[b]
        const overlap =
          p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h
        expect(overlap).toBe(false)
      }
    }
  })

  it('空卡片目录产出空布局', () => {
    expect(seedItems([])).toEqual([])
  })
})
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm test`

Expected: FAIL，`Failed to resolve import "./layout-ops"`。

- [ ] **Step 3: 实现**

- `findFirstFit`：先把 `size.w` 夹到 `[1, cols]`。从 `y = 0` 开始逐行、每行从 `x = 0` 到 `cols - w` 扫描，用矩形相交判断是否与任一 `occupied` 冲突；全部高度扫完仍无空位，返回 `{ x: 0, y: max(occupied.y + h) }`。
- `removeItem`：`filter(item => item.i !== instanceId)`。
- `insertItem`：已存在同 `i` 则原样返回（幂等），否则按 `x` 升序插入以保持稳定顺序。
- `maxBottom`：对每项用 `resolveSize` 取 `h`，返回 `max(y + h)`，空数组返回 0。
- `seedItems(cards)`：按数组顺序给每个卡片用 `defaultSizeId` 建一张，`i` 固定为 `inst_seed_${index}`（纯函数不能用 `randomUUID`），坐标由 `findFirstFit` 依次累加已有占位求得。

- [ ] **Step 4: 运行确认通过**

Run: `pnpm test`

Expected: PASS，新增 11 个用例全绿。

- [ ] **Step 5: 提交**

```bash
git add src/lib/layout-ops.ts src/lib/layout-ops.test.ts
git commit -m "feat: add grid auto-placement and layout edit operations"
```

---

### Task 4: 布局持久化

**Files:**
- Create: `src-tauri/src/layout.rs`
- Create: `src/services/layout.ts`
- Test: `src/services/layout.test.ts`
- Modify: `src-tauri/src/lib.rs`

**Interfaces:**
- Consumes: Task 2 的 `StoredItem`。
- Produces:
  - Rust 命令 `load_layout() -> Result<Option<String>, String>`、`save_layout(json: String) -> Result<(), String>`。
  - 前端 `export interface LayoutFile { version: number; items: StoredItem[] }`、`parseLayout(raw: string | null): LayoutFile`、`loadLayout(): Promise<LayoutFile | null>`、`saveLayout(file: LayoutFile): Promise<void>`。`null` 表示**文件不存在**（首启），与"文件存在但内容非法"回落成的空布局区分开——只有前者触发播种。
- Produces: 磁盘路径 `<appData>/DesktopPet/layout.json`。

- [ ] **Step 1: 写失败测试（解析层）**

`src/services/layout.test.ts`：

```ts
import { describe, it, expect } from 'vitest'
import { parseLayout } from './layout'

describe('parseLayout', () => {
  it('读不到文件时返回空布局', () => {
    expect(parseLayout(null)).toEqual({ version: 1, items: [] })
  })

  it('空字符串也回落空布局', () => {
    expect(parseLayout('')).toEqual({ version: 1, items: [] })
  })

  it('非法 JSON 回落空布局而不是抛错', () => {
    expect(parseLayout('{ oops')).toEqual({ version: 1, items: [] })
  })

  it('缺 items 字段时回落空布局', () => {
    expect(parseLayout('{"version":1}')).toEqual({ version: 1, items: [] })
  })

  it('items 不是数组时回落空布局', () => {
    expect(parseLayout('{"version":1,"items":{}}')).toEqual({ version: 1, items: [] })
  })

  it('丢掉字段残缺的条目，保留合法条目', () => {
    const raw = JSON.stringify({
      version: 1,
      items: [
        { i: 'a', cardKey: 'k', sizeId: 's', x: 0, y: 0 },
        { i: 'b', x: 1 },
      ],
    })
    expect(parseLayout(raw).items).toHaveLength(1)
  })

  it('把负坐标与非法档位夹成安全值', () => {
    const raw = JSON.stringify({
      version: 1,
      items: [{ i: 'a', cardKey: 'k', sizeId: '', x: -3, y: -1 }],
    })
    expect(parseLayout(raw).items[0]).toEqual({ i: 'a', cardKey: 'k', sizeId: '', x: 0, y: 0 })
  })
})
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm test`

Expected: FAIL，`Failed to resolve import "./layout"`。

- [ ] **Step 3: 实现解析层**

`src/services/layout.ts`：`parseLayout` 全程 `try/catch`，任何异常或结构不符都返回 `{ version: 1, items: [] }`。条目校验要求 `i`、`cardKey`、`sizeId` 都是字符串，`x`/`y` 是可转成有限数的值，然后 `Math.max(0, Math.trunc(v))`。

`loadLayout` / `saveLayout` 是 `invoke('load_layout')` / `invoke('save_layout', { json })` 的薄包装，序列化用 `JSON.stringify(file, null, 2)`。`loadLayout` 拿到的原始值为 `null` 时直接返回 `null`，否则交给 `parseLayout`。

- [ ] **Step 4: 实现 Rust 侧**

`src-tauri/src/layout.rs`：

- 用 `app.path().app_data_dir()` 得到 `<appData>/<identifier>`，再拼 `DesktopPet/layout.json`。注意 Tauri 2 的 `app_data_dir()` 已经包含 identifier 目录，所以**不要再拼一次**，实际路径是 `app_data_dir()/layout.json`。为对齐 spec §8.9 的 `<appData>/DesktopPet/`，本计划直接使用 `app_data_dir()` 的结果（macOS 下形如 `~/Library/Application Support/com.example.desktoppet/layout.json`），并在提交信息里写明这个偏差。
- `load_layout`：文件不存在返回 `Ok(None)`；读到内容返回 `Ok(Some(s))`；读失败（权限等）返回 `Err(描述)`。
- `save_layout`：确保父目录存在 → 写 `layout.json.tmp` → `sync_all()` → `rename` 覆盖 `layout.json`。任一步失败返回 `Err`。
- 在 `src-tauri/src/lib.rs` 里 `mod layout;` 并把两个命令加进 `generate_handler!`。

原子写不能用 `std::fs::rename` 跨文件系统时的行为差异，但这里同目录，安全。

- [ ] **Step 5: 加 Rust 单测**

`layout.rs` 末尾加 `#[cfg(test)]` 模块，测一个纯函数 `layout_path(root: &Path) -> PathBuf`，断言结果是 `root.join("layout.json")`。文件读写本身不测（依赖 Tauri AppHandle）。

- [ ] **Step 6: 运行确认通过**

Run: `cd src-tauri && cargo test`

Expected: PASS，1 个测试通过。

Run: `pnpm test`

Expected: PASS，新增 7 个用例全绿。

- [ ] **Step 7: 提交**

```bash
git add src-tauri/src/layout.rs src-tauri/src/lib.rs src/services/layout.ts src/services/layout.test.ts
git commit -m "feat: persist panel layout to appData via atomic write"
```

---

### Task 5: 网格渲染与卡片外框

**Files:**
- Create: `src/components/CardFrame.vue`
- Create: `src/windows/panel/useGridWidth.ts`
- Create: `src/lib/demo-cards.ts`
- Modify: `src/windows/PanelWindow.vue`
- Modify: `package.json`（`grid-layout-plus` 已装，版本 `1.1.1`，确认在 `dependencies` 里即可）

**Interfaces:**
- Consumes: Task 1 的 `.panel-canvas`、Task 2 的 `columnWidth` / `toRenderItems` / `fromRenderItems` / `RenderItem`、Task 3 的 `seedItems`、Task 4 的 `loadLayout` / `saveLayout`。
- Produces: `CardFrame.vue`，props `{ title: string; sizeLabel: string }`，默认插槽为卡片内容区。
- Produces: `useGridWidth(el: Ref<HTMLElement | null>): Ref<number>`，返回实时容器宽度。

- [ ] **Step 1: 写容器宽度 composable**

`src/windows/panel/useGridWidth.ts`：`onMounted` 建 `ResizeObserver` 观察传入元素，取 `entry.contentRect.width` 写入 ref；`onBeforeUnmount` 断开。初始值 900。

这个 composable 没有独立测试——`ResizeObserver` 需要真实布局，单测只能测 mock 行为，意义不大。但它很薄，正确性由 Task 5 Step 4 的肉眼验收覆盖。

- [ ] **Step 2: 写卡片外框**

`CardFrame.vue`：外层 `div.dp-card`，`background: var(--dp-color-surface-container)`、`border-radius: var(--dp-shape-radius-md)`、**无 border、无 box-shadow、无渐变**，`padding: 10px`，`height: 100%`，`overflow: hidden`。hover 时 `background: var(--dp-color-surface-container-high)`。内部 `<slot />` 外层再套一个 `div.dp-card-body`，`height: 100%`、`overflow: hidden`、`position: relative`。

`overflow: hidden` 是 Review Focus 2 的答案：720 宽时内容区只有 61×61，插件内容写超了必须被裁掉，不能让卡片撑破网格。

- [ ] **Step 3: 接进面板**

`PanelWindow.vue` 里：

- `const canvasEl = ref<HTMLElement | null>(null)`、`const gridWidth = useGridWidth(canvasEl)`、`const colW = computed(() => columnWidth(gridWidth.value))`。
- `const layout = ref<RenderItem[]>([])`、`const items = ref<StoredItem[]>([])`。
- `onMounted` 里取布局：`const file = await loadLayout()`。`file === null`（`layout.json` 不存在，首次启动）时用 `seedItems(DEMO_CARDS)` 播种并立即 `saveLayout`；否则用 `file.items`。然后 `layout.value = toRenderItems(items.value, DEMO_CARDS)`。

  播种只在文件不存在时发生——用户把卡片全删光后 `layout.json` 还在（`items: []`），不该被重新塞满。
- 模板里用 `<GridLayout v-model:layout="layout" :col-num="GRID_COLS" :row-height="colW" :margin="[GRID_MARGIN, GRID_MARGIN]" :responsive="false" :is-draggable="false" :is-resizable="false" :vertical-compact="true" :use-css-transforms="true">`，内部 `v-for` 渲染 `<GridItem :i="item.i" :x :y :w :h :min-w="1" :min-h="1">`，里面放 `<CardFrame>`。
- 卡片目录放在 `src/lib/demo-cards.ts`，本 task 就建好，Task 7 的抽屉直接复用：

  | key | title | defaultSizeId | sizes |
  |---|---|---|---|
  | `demo.clock` | 时钟 | `medium` | small 1×1、medium 2×2、large 3×3 |
  | `demo.weather` | 天气 | `wide` | wide 2×1、tall 2×3 |
  | `demo.todo` | 待办 | `medium` | medium 2×2、large 4×3 |
  | `demo.note` | 便签 | `small` | small 1×1、medium 2×1、large 2×2 |

  每档都要能放进 8 列。M4 会把这个常量换成插件清单的投影，`CardSpec` 结构不变——所以这里不要给它加 `pluginId` 之外的临时字段。

网格容器需要 `position: relative`，`GridLayout` 会自己撑高（`autoSize` 默认 true）。

- [ ] **Step 4: 肉眼验收**

Run: `pnpm tauri dev`

Expected: 面板里出现 4 张浅灰色圆角卡片（`DEMO_CARDS` 的播种结果），按落位规则从左上角依次排开、互不重叠，卡片之间 8px 间隙，边缘 8px 内边距。把窗口从 900 拉到 1200 宽，卡片等比变大且仍然对齐；缩到 720 宽，卡片等比变小且不重叠。

- [ ] **Step 5: 提交**

```bash
git add src/components/CardFrame.vue src/windows/panel/useGridWidth.ts src/windows/PanelWindow.vue src/lib/demo-cards.ts package.json
git commit -m "feat: render panel grid with square cells and host card frames"
```

---

### Task 6: 编辑态

**Files:**
- Create: `src/components/SizeSwitcher.vue`
- Create: `src/components/UndoBar.vue`
- Modify: `src/windows/PanelWindow.vue`
- Modify: `src/components/CardFrame.vue`

**Interfaces:**
- Consumes: Task 3 的 `removeItem` / `insertItem`、Task 2 的 `fromRenderItems` / `toRenderItems` / `resolveSize` / `GRID_COLS`、Task 4 的 `saveLayout`。
- Produces: `SizeSwitcher.vue`，props `{ sizes: SizeSpec[]; modelValue: string }`，emit `update:modelValue`；只渲染一项时不显示。
- Produces: `UndoBar.vue`，props `{ visible: boolean; message: string }`，emit `undo`。

- [ ] **Step 1: 加编辑态开关**

`PanelWindow.vue` 加 `const editing = ref(false)`。铅笔按钮 `@click="editing = !editing"`：

- 浏览态显示 `✎`，`aria-label="编辑布局"`，标题显示 `DesktopPet`。
- 编辑态显示 `完成`，`aria-label="完成编辑"`，标题显示 `编辑布局 · 完成`。

`Esc` 监听在 `editing` 为真时退出（`window.addEventListener('keydown')`，`onBeforeUnmount` 移除）。

`GridLayout` 的 `:is-draggable="editing"`、`:is-resizable="false"`——尺寸只能切档，不给拉伸手柄。

编辑态下给 `.panel-content` 加类 `is-editing`，样式里 `overflow: hidden`（锁滚动，边缘自动滚动见 Step 6）。

- [ ] **Step 2: 编辑态视觉**

- 卡片内容区：在 `CardFrame` 上加 `is-editing` 类时 `.dp-card-body { pointer-events: none; opacity: 0.55; }`。
- 网格辅助线：`GridItem` 内加一层 `.grid-guide`，仅在编辑态显示，`border: 1px dashed var(--dp-color-outline-variant)`、`border-radius` 同卡片、`pointer-events: none`。
- 尺寸标签：卡片右上角 `span.dp-size-label`，内容 `3×2`，仅编辑态显示。
- 删除按钮：右上角 `button.dp-delete`，`background: var(--dp-color-error)`、白色 `×`、24×24 圆角 12px，仅编辑态显示。

- [ ] **Step 3: 档位切换**

`SizeSwitcher.vue` 底部浮出一行分段按钮，`sizes.length <= 1` 时整个组件不渲染。点击某档：

1. 用 `resolveSize` 取新 `w`/`h`。
2. 更新 `items` 里该实例的 `sizeId`。
3. 重新 `toRenderItems` 覆盖 `layout`。
4. 触发 `saveLayout`。

切换后不重新落位——允许临时重叠，`verticalCompact` 会压缩；如果压缩结果仍冲突，由用户拖动解决。这个决定要写进代码注释。

- [ ] **Step 4: 删除与撤销**

删除：从 `items` 里 `removeItem`，同时把被删条目存进 `pendingUndo` ref，起 5 秒定时器；`UndoBar` 显示"已删除 · 撤销"。

撤销：`insertItem(items, pendingUndo)`，清定时器，隐藏撤销条。

5 秒内再删第二张：**直接覆盖 `pendingUndo` 并重置定时器**，撤销只能回滚最近一张。实现上就是给 `pendingUndo` 赋值前先 `clearTimeout`。

`onBeforeUnmount` 清定时器。

- [ ] **Step 5: 键盘操作**

编辑态点击卡片时记录 `selectedId`，卡片加 `is-selected` 类（`outline: 2px solid var(--dp-color-primary)`）。

`keydown` 处理（仅在 `editing && selectedId` 时生效）：

- `ArrowLeft/Right/Up/Down`：把该实例的 `x`/`y` 加减 1，夹到 `[0, GRID_COLS - w]` 与 `>= 0`，然后重新 `toRenderItems` 并保存。
- `Delete` / `Backspace`：走与删除按钮相同的函数（含撤销条）。

**不实现 spec §8.3.1 里的 `Shift + 方向键改尺寸`**：尺寸由 `sizeId` 决定，自由改一格会造出档位表里不存在的 `w`/`h`，与"没有拉伸手柄"的前提冲突。要改尺寸请用档位分段控件。这条写进代码注释。

- [ ] **Step 6: 拖动保存与边缘自动滚动**

`GridLayout` 的 `@layout-updated="onLayoutUpdated"`：`items.value = fromRenderItems(layout.value, items.value)`，然后 `saveLayout({ version: 1, items: items.value })`。

注意 `layout-updated` 在每次拖动结束和压缩后都会触发，不要在里面做 `toRenderItems` 回写（会打断正在进行的拖拽动画）。

**边缘自动滚动**：编辑态锁了 `overflow`，拖到底部就拖不下去（Review Focus 3）。做法是拖动期间在 `window` 上挂 `pointermove`：取 `.panel-content` 的 `getBoundingClientRect()`，当 `clientY` 距上边缘 < 48px 或距下边缘 < 48px 时，用 `requestAnimationFrame` 循环 `scrollBy(0, ±12)`，直到指针离开该区域或拖动结束。松手（`dragEvent` 的 `dragend` 或 `pointerup`）时停掉 rAF 并移除监听。

不要用浏览器的默认拖拽自动滚动——它会让卡片坐标与容器滚动量不同步，松手后位置偏移。

- [ ] **Step 7: 肉眼验收**

Run: `pnpm tauri dev`

1. 点铅笔进入编辑态：标题变"编辑布局 · 完成"、卡片内容变淡、出现网格虚线和尺寸标签、右上角出现删除按钮。
2. 拖动一张卡片，松手后吸附到格子。
3. 把卡片往下拖到面板底部附近，内容区应自动向上滚，能拖到第 6 行以后。
4. 点档位切换：卡片立刻变形，仍占同一个 `instanceId`。
5. 选中一张卡片按方向键，它按格移动；按 `Delete` 删除并出现撤销条。
6. 删除一张：撤销条 5 秒后消失；再删一张并点撤销，只回滚最近一张。
7. 编辑态下滚轮不滚动内容区，退出编辑态后恢复。
8. 按 `Esc` 或点"完成"退出编辑态。

- [ ] **Step 8: 提交**

```bash
git add src/components/SizeSwitcher.vue src/components/UndoBar.vue src/components/CardFrame.vue src/windows/PanelWindow.vue
git commit -m "feat: add edit mode with drag, size switching, delete and undo"
```

---

### Task 7: 添加抽屉与空状态

**Files:**
- Create: `src/components/AddCardDrawer.vue`
- Modify: `src/windows/PanelWindow.vue`

**Interfaces:**
- Consumes: Task 3 的 `findFirstFit` / `maxBottom`、Task 6 的编辑态。
- Produces: `AddCardDrawer.vue`，props `{ open: boolean; cards: CardSpec[] }`，emit `close`、`add(cardKey)`。

- [ ] **Step 1: 确认卡片目录已就位**

`src/lib/demo-cards.ts` 的 `DEMO_CARDS` 在 Task 5 已建好，本 task 不改它。若 Task 5 漏建，按 Task 5 Step 3 的表格补齐四个条目再继续。

- [ ] **Step 2: 抽屉组件**

右侧滑出，固定 `position: fixed; right: 0; top: 40px; bottom: 0; width: 320px`，`background: var(--dp-color-surface-container-highest)`，`box-shadow` 向左投影。顶部搜索框（本 task 只做输入框，不做过滤），下面按 `pluginName` 分组。本计划没有插件概念，分组标题统一写"内置示例"。

每项：左侧 32×32 的方块缩略图，用 CSS 按 `defaultSize` 的 `w:h` 比例画一个边框方块；右侧标题；多档时右下角小徽标 `N 档`。

点一项即 `emit('add', card.key)`，抽屉不关闭；底部显示"本次已添加 N 个"。

`open` 为 false 时整个组件 `v-if` 不渲染。

- [ ] **Step 3: 接线落位**

`PanelWindow.vue` 的 `onAdd(cardKey)`：

1. 找 `CardSpec`，`resolveSize(card, card.defaultSizeId)` 得到 `w`/`h`。
2. `const occupied = toRenderItems(items.value, DEMO_CARDS).map(({ x, y, w, h }) => ({ x, y, w, h }))`。
3. `const pos = findFirstFit(occupied, { w, h })`。
4. `const instanceId = 'inst_' + crypto.randomUUID().slice(0, 8)`。
5. `items.value = [...items.value, { i: instanceId, cardKey, sizeId: card.defaultSizeId, ...pos }]`。
6. `layout.value = toRenderItems(items.value, DEMO_CARDS)`，`saveLayout`。
7. 找到新卡片的 DOM 元素，`scrollIntoView({ behavior: 'smooth', block: 'nearest' })`，并加 `is-new` 类，1.2 秒后移除（`outline` 色实底高亮）。

两个入口：

- 标题栏的 `＋` 按钮 `@click="drawerOpen = true"`。
- 面板空白处右键：`.panel-canvas` 上 `@contextmenu.prevent`，仅当 `e.target === canvasEl`（点在空白而不是卡片上）时打开抽屉，同样显示在浏览态——布局调整是低频操作，但添加入口不该要求先进编辑态。

- [ ] **Step 4: 空状态**

`items.length === 0` 时，`.panel-canvas` 里显示居中提示："还没有卡片" + 一个"添加卡片"按钮（点击开抽屉）。有卡片时隐藏。

- [ ] **Step 5: 肉眼验收**

Run: `pnpm tauri dev`

1. 空布局时显示"还没有卡片"。
2. 点 `＋` 打开抽屉，连点"时钟"三次，抽屉不关，底部显示"本次已添加 3 个"。
3. 新卡片按左上优先顺序落位，不重叠，添加后自动滚到新卡片并有高亮。
4. 加满一行后新卡片换到下一行。
5. 关掉应用重开，卡片位置与档位完全一致。

- [ ] **Step 6: 提交**

```bash
git add src/components/AddCardDrawer.vue src/lib/demo-cards.ts src/windows/PanelWindow.vue
git commit -m "feat: add card drawer with auto placement and empty state"
```

---

## 完成后应达到的状态

- 面板是 8 列正方形网格，卡片外框由宿主绘制、纯色无边框。
- 浏览态内容可交互但不可拖；编辑态可拖、可切档、可删、可撤销，内容层不接事件。
- 布局写进 `layout.json`，重启后原样还原；文件损坏时回落空布局而不是白屏。
- `pnpm test` 全绿（M1 的 20 个 + 本计划新增 27 个：grid 9、layout-ops 11、layout 解析 7）。
- `pnpm build` 与 `cargo test` 通过。
- M4 拿到的是：一个能往 `GridItem` 里塞插件渲染结果的容器，以及一套 `CardSpec` → `sizes[]` 的现成档位机制。
