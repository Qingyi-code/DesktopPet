# 设置页 M3 密度与间距对齐 — 设计文档

日期：2026-12-06 · 状态：已批准（用户确认方向 a + 仅设置页，并补充风格选择器偏大问题）

## 意图

排版升档（typescale 角色落地）后组件整体变高，但设置页仍被全局紧凑密度与 8px 一刀切间距压着，观感局促。把设置页对齐 M3 默认密度与 4dp 基线网格节奏。

用户补充观察：主题设置里的风格选择器（`md-outlined-select`，`ThemePane.vue` 风格行）明显大于其他组件。Recon 确认原因：`controls.css` 的紧凑覆盖没有任何 select token，且 MWC 2.5 的 `md-outlined-select` 没有独立 `container-height` token——高度由底层 `md-outlined-field` 的 top/bottom space（默认各 16px）加内容行高撑出约 56px，而旁边的 chip 28px、text-field 32px。

## 方案取舍（Approaches）

- **(a) 对齐 M3 默认密度（选定）**：设置域 MWC 控件恢复默认高度，间距按 4dp 网格放大。更接近原生 M3 观感，代价是同窗口内容行数变少。
- (b) 保持紧凑、只重排节奏（否决）：组件维持 32px，仅重排 gap 层级。用户明确选择回到 M3 默认密度。

## 范围

仅设置域：`.settings-pane`（`SettingsPage.vue`，所有 pane 的公共祖先）及其内部的 DpSection/DpRow/MWC 控件。抽屉（`AddCardDrawer.vue`）、对话框（设置域内的 `M3Dialog` 除外，见下）、WindowChrome、宠物面板不动——`controls.css` 的 `:root` 紧凑 token 原样保留。

落点依据（已核实）：

- `DpSection`/`DpRow`/`ThemeCard` 只被 `src/windows/settings/` 使用，可直接改组件文件。
- `M3Select`/`M3Radio`/`M3Switch`/`M3Slider`/`M3TextField`/`M3FilterChip` 仅设置域使用（`M3TextField` 另被抽屉使用，但其内部无尺寸样式，无影响）。
- `LlmModelEditor` 的 `M3Dialog`（`md-dialog`）不 teleport，元素仍在 `.settings-pane` DOM 内，浏览器 top-layer 只做视觉提升——`.settings-pane` 上设置的自定义属性经扁平树继承进 shadow DOM，对话框内密度一致。

## 设计

### 1. 间距刻度（`tokens.css`）

MWC 无全局 spacing token，自建 4dp 基线网格刻度（定义全局、仅设置域消费）：

```css
--dp-space-1: 4px;  --dp-space-2: 8px;   --dp-space-3: 12px;
--dp-space-4: 16px; --dp-space-5: 24px;  --dp-space-6: 32px;
```

消费形式统一 `var(--dp-space-N, <该档数值>)`（与现有 color/font 变量的 fallback 惯用法一致）。

### 2. 密度恢复（`SettingsPage.vue` `.settings-pane` 作用块）

MWC 2.5 默认值（`node_modules/@material/web/tokens/versions/v0_192` 核实）：按钮容器高 40px、filter-chip 32px、icon-button state-layer 40px/图标 24px、field top/bottom space 16px（text-field/select 默认约 56px）。

设置域覆写（全局紧凑覆盖不动，其他窗口维持 32px 密度）：

```css
.settings-pane {
  --md-filled-button-container-height: 40px;
  --md-outlined-button-container-height: 40px;
  --md-text-button-container-height: 40px;
  --md-outlined-field-top-space: 8px;
  --md-outlined-field-bottom-space: 8px;
  --md-filter-chip-container-height: 32px;
  --md-icon-button-state-layer-height: 40px;
  --md-icon-button-state-layer-width: 40px;
  --md-icon-button-icon-size: 24px;
}
```

field top/bottom space 用 8px 而非默认 16px：让 text-field 与 select 与按钮统一 40px 行高（8 + 24 行高 + 8）。这同时修复风格选择器偏大问题——必须走 `--md-outlined-field-*`，写 `--md-outlined-select-container-height` 无效。

### 3. 组件间距（DpSection/DpRow）

- `.dp-section` gap 8→16（--dp-space-4）：分区标题与内容拉开
- `.dp-section-head` gap 8 保持（--dp-space-2）；`.dp-section-actions` gap 6→8
- `.dp-section-body` gap 8→12（--dp-space-3）
- `.dp-row` gap 8→12（--dp-space-3）；`.dp-row-field` gap 8 保持（--dp-space-2）
- `.dp-row-label`：`flex: 0 0 76px`→`104px`（最长标签"卡片背景透明度"7 字 × body-medium 14px = 98px，104 在网格上），opacity 0.7 保留

### 4. 各 pane 落地

- 7 个 pane 顶层（`.pane`/`.theme-pane`）gap 24→32（--dp-space-6）
- 其余硬编码 gap 按就近档位转变量：4→space-1、6→space-2、8→space-2、10→space-3、12→space-3、24（非顶层）→space-5
- `controls.css` `.dp-choices` gap 10→12（--dp-space-3，该类仅设置域使用）
- `ThemePane` `.color-input` 28×24→40×32（配合 40px 控行高）；`.name-input` 高 32→40
- `SettingsPage` 自身：`.settings-body` gap 12、`.settings-nav` gap 4 转变量；`.settings-pane` padding `12px 14px`→`12px 16px`

### 5. 排版体系不动

typescale 角色、dp-font 别名、守门测试 `typography.test.ts` 原样保留。

## 非目标

- 不删除全局紧凑覆盖（其他窗口维持 32px 密度）
- 不动抽屉、WindowChrome、宠物面板等设置窗口之外的区域
- 不给 select 换组件或引 MWC 之外的下拉方案

## 验证

- 守门测试 `src/styles/spacing.test.ts`（node:fs 惯用法，仿 `typography.test.ts`）：间距刻度声明、设置域密度恢复块、全局紧凑 token 未被误删、设置域无硬编码 gap
- Tauri 手动冒烟：风格选择器与相邻控件同高、"卡片背景透明度"标签不换行、行数减少可接受、明暗两主题观感、设置内对话框行高一致
