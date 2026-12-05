# 卡片背景透明度语义修正 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 「卡片透明度」只作用于卡片背景（内容全清晰），设置页标签改为「卡片背景透明度」。

**Architecture:** `.dp-card` 从整体 `opacity` 改为背景色 `color-mix` 掺透明；CSS 变量名、数据字段、钳制范围全部不变，纯语义修正。

**Tech Stack:** Vue 3 SFC / 原生 CSS（color-mix + calc）。

**Spec:** `docs/superpowers/specs/2026-12-05-card-bg-opacity-design.md`

## Global Constraints

- 数据字段名 `panel.cardOpacity` 不变，钳制保持 0.3–1（`PanelWindow.vue` 现有逻辑不动）。
- CSS 变量名 `--dp-card-opacity` 不变（`PanelWindow.vue:290` 写、`CardFrame.vue` 读）。
- 必须保留不支持 color-mix 时的实色兜底：实色 `background` 行在前、color-mix 行在后。
- `.dp-card.is-editing .dp-card-body` 的 `opacity: 0.55`（编辑态内容淡出）不受影响。
- 组件窗口（未写变量的窗口）默认 1 → 视觉与改动前完全一致。

## Review Focus

- 不支持 color-mix 的旧 WKWebView → 前一行实色兜底生效，卡片保持实色不消失。验证：Task 1 手工步骤（无法单测 CSS 计算值）。
- `cardOpacity = 1` → `color-mix(…100%…)` 与实色完全等价，改前改后视觉零差异。验证：Task 1 手工步骤。
- 编辑态拖动卡片时内容层仍有 0.55 淡出。验证：Task 1 手工步骤。
- 主仓库可能存在的未提交改动不得丢失——执行时按当时 `git status` 为准，只动本计划列出的文件。验证：Task 1 提交前 `git status` 核对。

---

### Task 1: CardFrame 背景透明 + ThemePane 标签

**Files:**
- Modify: `src/components/CardFrame.vue:16-37`（`.dp-card` 与 `.dp-card:hover`）
- Modify: `src/windows/settings/ThemePane.vue`（「卡片透明度」DpRow）
- Modify: `src/windows/PanelWindow.vue:283-291`（`applyPanelSettings` 注释）

**Interfaces:**
- Consumes: 现有 `--dp-card-opacity`（PanelWindow 写入，0.3–1 的数字字符串）。
- Produces: 无新接口；`--dp-card-opacity` 语义变为"卡片背景不透明度"。

- [ ] **Step 1: 修改 CardFrame 背景写法**

`.dp-card` 中删除 `opacity: var(--dp-card-opacity, 1);` 一行，`background: var(--dp-color-surface-container);` 改为：

```css
/* 透明度只作用于背景：内容（文字/插件 UI）始终全清晰。
   实色在前作兜底——不支持 color-mix 的 WebView 保持实色 */
background: var(--dp-color-surface-container);
background: color-mix(in srgb, var(--dp-color-surface-container)
            calc(var(--dp-card-opacity, 1) * 100%), transparent);
```

`.dp-card:hover` 的 `background` 同样改为两行（`surface-container-high` 版本）。`transition` 保持不变。

- [ ] **Step 2: ThemePane 标签改名**

「卡片透明度」DpRow 的 `label` 改为 `卡片背景透明度`；hint `0.3 – 1` 不变；`onOpacity` 与提交逻辑不动。

- [ ] **Step 3: PanelWindow 注释更新**

`applyPanelSettings` 上方注释改为说明新语义（只调背景不透明度），函数体不动。

- [ ] **Step 4: 全量校验**

Run: `pnpm test && pnpm build`
Expected: 测试全绿、vue-tsc 无错误、vite 构建成功（CSS 改动无单测缝，靠构建校验语法）

- [ ] **Step 5: 手工验证（pnpm tauri dev）**

设背景透明度 0.3 + 开壁纸：卡片内容文字全清晰、背景透出模糊壁纸；设回 1 与改前视觉一致；编辑态内容层仍淡出；跟随主题模式下卡片背景变淡但文字清晰。

- [ ] **Step 6: Commit**

```bash
git add src/components/CardFrame.vue src/windows/settings/ThemePane.vue src/windows/PanelWindow.vue
git commit -m "fix: 卡片透明度改为仅作用于卡片背景，标签更名卡片背景透明度"
```
