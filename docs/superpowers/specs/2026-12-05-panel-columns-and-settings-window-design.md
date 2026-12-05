# 网格列数可配置 + 独立设置窗口（含共享窗口外壳）— 设计

## 为什么

1. 面板现在固定 8 列，密度不可调；用户希望手填列数（4–12），用更少列把卡片放大、用更多列放得更密。
2. 设置页住在面板窗口里（`#/settings` 替换面板内容），调主题或列数时看不到面板本身，只能改完再切回去看。用户要的是**边调边看**。
3. 面板窗口的标题栏与按钮是手写的；设置窗要成为第二个窗口，需要把「标题 + 工具栏 + 窗口控制按钮 + 边框」抽成一个低耦合组件，两窗共用。

三件事合成一次改动：列数是设置项，设置要挪进独立窗口，窗口外观要共享。

## 目标

- `settings.json` 的 `panel.cols` 决定面板列数，手填，范围 4–12，默认 8，改完即时生效。
- 改列数时已有布局**按阅读顺序重排**：不丢卡、不重叠、结果可测。
- 设置成为独立窗口：面板保持可见并实时跟随主题、列数等设置变化。
- 抽出 `WindowChrome`：标题、工具栏插槽、关闭按钮、1px 边框；面板与设置窗共同使用；组件不依赖 Tauri、服务层或设置状态。

## 非目标

- 不按窗口宽度自动算列数（用户明确要手填）。
- 不记忆设置窗的位置/大小；每次打开重新摆位（后续可加）。
- 不按列数抬高面板最小宽度：12 列时 900 宽面板每格约 66px（最小窗口 720 宽时约 51px），低于基础设计「1×1 不低于 81×81」，接受这个密度代价；默认 8 列仍是每格约 108px。
- 不做设置窗的 `alwaysOnTop`、`transient`/child 关系：普通窗口，跟面板一起被用户正常切换。
- 不加圆角、不把窗口改成透明（圆角需要透明窗口，四角会露底色，另案处理）。
- 不做最小化按钮，不做多个设置窗。
- 不重做主题系统与已有设置页内容，只搬窗口与外壳。

## 反目标

- 改列数导致卡片丢失、重叠、或坐标写坏。
- 设置窗与面板显示不一致（改完一边另一边不跟）。
- 窗口标签漏配权限，窗口打开后 `invoke` 全被拒（就是上轮通知报错那种）。

## 现状（相关部分怎么运作）

- `GRID_COLS = 8` 被面板 `<GridLayout :col-num>`、`columnWidth()`、`clampX()`、键盘移动、`findFirstFit()` 共用；列宽 = 面板内容区宽度 ÷ 列数，行高等于列宽，所以格子正方形、行数自动增长。
- 布局文件只存 `x/y` 格坐标；卡片占几格由插件清单的 `sizeId` 决定（现为 2×2、2×3、3×3）。
- 设置页是面板窗口的一个 hash 视图；齿轮与托盘都是「先叫出面板再切视图」。
- 面板窗口无边框、无圆角；标题栏 40px，右侧 ＋ / ✎ / ⚙ / ×，× 走「隐藏或退出」逻辑。
- 主题与设置已经跨窗口广播（`dp://settings-changed`），每个窗口都跑 `initThemeBridge`。

## 约束

- 设置在内存里只有一份，写入走 `useSettings.update`（先落界面、失败回滚、再广播）。
- 运行时窗口标签默认没有权限；`settings` 必须写进 `capabilities/default.json` 的 `windows`。
- 外壳组件不得 import Tauri API / 服务层；关闭只发事件，摆位与生命周期留在窗口侧。
- 布局迁移必须是纯函数，能在 vitest 里覆盖。

## 方案

**A. 列数迁移**（三选一，选 3）
1. 钳到右边界后交给竖向压缩：改动最小，但多张卡会落在同一列，重叠感明显。
2. 按比例缩放 x：相对分布保留，坐标不可预测，仍可能重叠。
3. **按阅读顺序重排**：按原 `y`、`x` 排序，用现有 `findFirstFit` 依次装进新网格。位置一定会变，但确定性、可测、无重叠。选它。

**B. 设置窗创建方式**（二选一，选 2）
1. 静态预建隐藏窗口，打开 = show + focus，关闭 = hide：开窗瞬时，webview 常驻内存。
2. **Rust 按需创建**：`open_settings` 命令里窗口不存在就建、存在就聚焦；关闭即销毁。不常驻内存，首次打开多一百来毫秒。选它，和「卡片窗口按需创建」的思路一致。

**C. 窗口外壳的边界**（二选一，选 2）
1. 只抽头部：耦合最低，但边框/背景仍各自定义。
2. **整窗外壳**：背景 + 1px 边框 + 标题 + 工具栏插槽 + 关闭按钮 + 主体插槽。两窗同款，页面只填内容。选它；「工具栏采用外部注入」，面板把 ＋ / ✎ / ⚙ 注入，设置窗不注入。

**D. 边框形状**（我的判断，可纠正）：**1px 直角内描边**（`box-shadow: inset 0 0 0 1px var(--dp-color-outline-variant)`），不做圆角。圆角需要 `transparent: true` 的窗口，否则四角露出窗口底色；透明窗口又要重新验拖拽与阴影，不在本次范围。选直角描边，两窗外观一致且不动窗口属性。

## 设计

### 1. 设置字段

```ts
panel: {
  cardOpacity: number
  showCardTitle: boolean
  cols: number   // 4–12，默认 8
}
```

`DEFAULT_SETTINGS.panel.cols = 8`；`mergeSettings` 把它归一化：非有限数或缺省 → 8，四舍五入后钳到 4–12。界面输入再钳一次（用户输入 `9` 或滚轮改到 `8` 都走同一条 `update`）。

### 2. 网格函数

`src/lib/grid.ts`：

```ts
export const DEFAULT_GRID_COLS = 8
export const CARD_CONTENT_COLS = 8   // 展开的组件窗口内部栅格，保持固定
export function columnWidth(gridWidth: number, cols = DEFAULT_GRID_COLS, marginPx = GRID_MARGIN): number
export function clampX(x: number, w: number, cols = DEFAULT_GRID_COLS): number
export function toRenderItems(items: StoredItem[], cards: CardSpec[], cols = DEFAULT_GRID_COLS): RenderItem[]
```

`toRenderItems` 把 `w` 钳到 `cols`（只影响渲染，不改 `sizeId`）：插件最大声明 3 宽，正常不会触发，但 4 列时仍要防止越界。

`src/lib/layout-ops.ts` 新增纯函数：

```ts
export function findFirstFit(items: StoredItem[], cards: CardSpec[], size: CardSize, cols: number): StoredItem
export function needsReflow(items: StoredItem[], cards: CardSpec[], cols: number): boolean
export function reflowItems(items: StoredItem[], cards: CardSpec[], cols: number): StoredItem[]
```

- `findFirstFit` 增加 `cols` 参数，默认 `DEFAULT_GRID_COLS`；`seedItems`、`addCard` 等所有调用点都显式传当前列数（否则 4 列下新卡会落到 x=5）。
- `reflowItems`：排序按 `(y, x)`，宽度按 `resolveSize` 并钳到 `cols`，依次 `findFirstFit`。返回新数组，不改入参。
- `needsReflow`：任一卡片 `x + w > cols` 即为真（含 `x >= cols`）。只读判断，供加载路径决定要不要重排。

### 3. 面板

- `cols` 保存为 `ref(DEFAULT_GRID_COLS)`；启动读设置、`dp://settings-changed` 时重读（现有广播处理扩展 `applyPanelSettings`）。
- `<GridLayout :col-num="cols">`、`colW = columnWidth(gridWidth, cols)`、键盘移动与 `findFirstFit` 都带 `cols`。
- 列数变化时：`items = reflowItems(...)` → `syncLayout()` → `persist()`；设 `reflowing` 标志，忽略随后由 `layout-updated` 触发的回写；清空待撤销快照（旧坐标在新列数下无意义）。
- 加载时自愈：读到布局后若 `needsReflow(items, cards, cols)` 为真（设置丢失回落到 8、布局文件手改、上次重排中断都可能造成），跑一次 `reflowItems` 并**落盘一次**。判定必须在设置、布局、插件清单（`sizeId → 宽`）都就绪之后，否则宽度退化成 1 会漏判。这样越界卡片不会凭空消失，也不用给布局文件加版本号。
- 面板自己的设置状态仍只用于 CSS 变量（透明度、标题），列数单独一个 ref，不引入整份 settings 对象。

### 4. 设置窗口

- Rust 新命令 `open_settings(app)`（同步命令，不阻塞对话框）：`get_webview_window("settings")` 存在则 `show + set_focus`；否则用 `WebviewWindowBuilder` 建：`label "settings"`、`url index.html`、标题「设置」、720×640、最小 600×520、`decorations(false)`、可调大小、不透明。
- 摆位抽成纯函数 `place_beside(panel: Rect, size: (w, h), work: Rect, gap: 12) -> (x, y)`（物理像素），顺序固定：
  1. 右侧：`panel.right + gap + w <= work.right` → 放右侧，`y = panel.top`。
  2. 否则左侧：`panel.left - gap - w >= work.left` → 放左侧。
  3. 两侧都放不下（1440 宽屏 + 900 面板 + 720 设置窗就是这种情况）→ 选空闲更大的一侧，把窗口**钳到那侧的工作区边缘**：右侧 → `x = work.right - w`，左侧 → `x = work.left`。允许压住面板靠那一侧的一半左右，面板另一半仍可见，主题与列数变化照样能预览。
  4. `y` 一律 `clamp(panel.top, work.top, work.bottom - h)`，避免超出工作区。补 Rust 单测覆盖这四种结果。
- 托盘「设置」：`show_panel` 后调用 `open_settings`（保证有东西可预览）。面板齿轮：`invoke('open_settings')`。
- 关闭面板时（隐藏分支）一并关闭设置窗；退出应用本来就一起退。
- `main.ts`：`label === 'settings'` 时挂载 `SettingsWindow.vue`。
- 删除面板里的设置路由：`PanelWindow` 去掉 `SettingsPage`、`route`、`hashchange`、`dp://open-settings` 监听；`src/lib/route.ts` 与 `route.test.ts` 一并删除（没有第二个使用点）。

### 5. `SettingsWindow.vue`

```vue
<WindowChrome title="设置" @close="close">
  <SettingsPage />
</WindowChrome>
```

`close` 调 `getCurrentWindow().close()`。窗口由 Rust 按需创建，关闭即销毁，下次再建。

### 6. `WindowChrome.vue`（`src/components/`）

```ts
defineProps<{ title: string }>()
defineEmits<{ close: [] }>()
// slots: toolbar（头部右侧、关闭按钮之前）、default（主体）
```

结构：

```
.window-frame            100vh / flex column / 主题背景与文字色 / 1px 内描边 / overflow hidden
├─ header.window-bar     40px / data-tauri-drag-region / padding 0 8px 0 16px
│   ├─ span.window-title 13px 600 / data-tauri-drag-region
│   ├─ div.window-toolbar  <slot name="toolbar" />
│   └─ button.window-close  ×  / aria-label 关闭 / emit('close')
└─ main.window-body      flex:1 / min-height:0 / <slot />
```

- 不 import Tauri、服务层、`useSettings`；关闭只是事件。
- 头部按钮统一用 `controls.css` 里新增的 `.dp-icon-btn`（28×28、圆角 sm、透明底、`on-surface-variant` 文字、hover 用 `surface-container-high`）。面板注入的 ＋ / ✎ / ⚙ 也用这个类，外观由全局样式统一，外壳不 `:slotted` 去改造注入内容。
- 面板改成 `<WindowChrome :title="editing ? '编辑布局 · 完成' : 'DesktopPet'" @close="hide">`，工具栏插槽放三个按钮；`<main class="panel-content">` 等现有内容进默认插槽。
- 设置页去掉自己的头部与 `back` 事件；`SettingsPage` 只保留导航 + 内容区，`height:100%` 由外壳主体承接。

### 7. 权限

`capabilities/default.json`：

- `windows` 增加 `"settings"` 与 `"card-*"`（运行时创建的卡片窗口目前不在任何 capability 里，其 `invoke` 会被拒）。
- `permissions` 增加 `core:window:allow-close`（设置窗关闭按钮）与 `core:webview:allow-create-webview-window`（前端 `new WebviewWindow()` 建卡片窗需要它，它不在 `core:default` 里，缺了卡片窗口根本建不出来）。
- 实机验证：展开一张卡片，确认窗口出得来、内容加载正常、卡片内的 `invoke`（尺寸上报 / 关闭）不被拒。

### 8. 实时预览的链路

- 主题：设置窗内改色 → `useSettings.update` 落盘 → 广播 → 面板 `initThemeBridge` 重应用。已有链路，不动。
- 列数：设置窗改数 → 广播 → 面板重读 → `cols` 变化 → 重排 + 写布局 → `colW` 重算、GridLayout 重排。两窗各自读设置，不共享内存。

## 测试

- `layout-ops.test.ts`：`reflowItems` 保数量、无重叠、按阅读顺序、宽度钳到列数；4 列下 3 宽卡不越界；`needsReflow` 在 `x + w > cols`、`x >= cols`、全部合法三种情况下的判定。
- `grid.test.ts`：`columnWidth(cols)`、`clampX(cols)`、`toRenderItems` 的 `w` 钳制。
- `settings.test.ts`：`cols` 缺省/非数字/越界归一化。
- Rust：`place_beside` 的右侧、左侧、两侧都不够时右贴边、左贴边，以及 `y` 钳制。
- 删除 `route.test.ts`（模块不存在了）。
- `pnpm test`、`vue-tsc --noEmit`、`pnpm build`、`cargo test` 全绿。

## 手工验收（真实窗口）

1. 设置页「功能面板」改列数 8→4：面板立刻变 4 列，卡片按原顺序重排、无重叠；重启后仍是 4 列。
2. 4→12 再改回 8：不丢卡；插件卡片宽度不越界；12 列格子明显变小但仍可点。
3. 面板齿轮：打开独立设置窗，面板原地可见；再点齿轮只聚焦、不新开第二个。
4. 1440 宽屏（面板 900 在中间）打开设置窗：窗口贴到工作区右边缘、压住面板右半，面板左半仍能看到主题与列数变化；把面板拖到屏幕左侧再开，窗口改贴左边缘。
5. 设置窗里改浅色 `primary`：面板、设置窗一起变。
6. 设置窗里改列数：面板即时重排，设置窗不抖。
7. 关闭设置窗只关它；关闭面板按“隐藏/退出”设置走，且设置窗一起消失。
8. 两个窗口外观一致：标题栏高度、按钮尺寸、1px 边框；注入工具栏的按钮 hover 效果一致。
9. 展开一张卡片：组件窗口能建出来、内容加载正常、卡片内 `invoke` 不被拒（`card-*` 与 `core:webview:allow-create-webview-window` 生效）。
10. 手工把 `settings.json` 删掉或把 `cols` 写成 12，再启动：若布局里有超出 8 列的卡片，面板重排一次且 `layout.json` 被写回合法坐标。
11. 拖动两个窗口、切换浅/深色，边框与标题文字都随主题变。

## 留给实现者的余地

- Rust 摆位函数的具体签名与物理/逻辑坐标换算（`gap` 固定 12）。
- `reflowItems` 内部是否复用 `seedItems` 的累加方式。
- 面板 `reflowing` 标志的具体实现（flag + `nextTick`，还是先断开 `@layout-updated`）。
- `SettingsPage` 去掉头部后 `.settings-root` 的高度归属（外壳主体 flex 还是页面自己 100%）。
