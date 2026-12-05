# 设置面板字号 Token 规范化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 定义 4 档字号 token（`--dp-font-xs/sm/md/lg`）并替换设置面板内全部 16 处硬编码 font-size，修复插件标题层级倒挂（16px 泄漏 > 13px 块标题）。

**Architecture:** tokens.css 定义 token；controls.css 与 ui 组件、各 pane 的硬编码值逐一换成 `var(--dp-font-*, 原值 fallback)`；六个 pane 根元素显式声明基准字号 `--dp-font-sm`。纯 CSS 改动，验证靠 grep 断言 + 现有测试套件。

**Tech Stack:** CSS（design tokens）+ Vue SFC scoped styles。

**Spec:** `docs/superpowers/specs/2026-12-05-font-size-tokens-design.md`（含 token 定义与使用说明，是交付物的一部分）

## Global Constraints

- 不新增依赖；纯 CSS/SFC 样式改动，不改任何脚本逻辑。
- 每处替换的 fallback 必须与 token 定义值一致：`--dp-font-xs` 的 fallback 是 `11px`、`sm` → `12px`、`md` → `13px`、`lg` → `15px`。
- 仅改设置面板范围：`src/styles/controls.css`、`src/components/ui/*`、`src/windows/settings/*`；不动面板/宠物窗口与 WindowChrome。
- 每个任务结束 `pnpm test` 全绿、`pnpm build` 通过。

## Review Focus

- 硬编码 font-size 残留（漏改一处就会留下不一致层级）→ Task 3 的 grep 断言钉住。
- fallback 与 token 定义值不一致（如 `var(--dp-font-sm, 13px)`）→ Task 3 列出全部 token 用法逐行核对。
- pane 根元素基准字号修复后，插件页层级仍倒挂（`.name` 只允许靠 weight 强调）→ Task 3 手测清单。
- 某处文本不知道该落哪一档 → spec 的「使用说明」表是唯一依据；任务执行者不得自造新档位。
- tokens.css 定义本身写错值 → Task 1 的 grep 断言钉住四个定义。

---

### Task 1: 定义字号 token

**Files:**
- Modify: `src/styles/tokens.css`
- Create: 无（spec 文档 `docs/superpowers/specs/2026-12-05-font-size-tokens-design.md` 已包含 token 定义与使用说明，随本任务一起提交）

**Interfaces (Produces):**
- `--dp-font-xs: 11px`、`--dp-font-sm: 12px`、`--dp-font-md: 13px`、`--dp-font-lg: 15px`，定义在 `tokens.css` 的 `:root` 中（`--dp-window-radius` 之后），每个带一行用途注释。

- [ ] **Step 1: 在 `:root` 追加四个定义**（按 Interfaces 的名称、值、顺序、注释逐字写入）

- [ ] **Step 2: 验证定义存在**

Run: `grep -n "dp-font-" src/styles/tokens.css`
Expected: 恰好 4 行定义（xs/sm/md/lg）

- [ ] **Step 3: 验证并提交**

Run: `pnpm test && pnpm build`
Expected: 全绿

```bash
git add src/styles/tokens.css docs/superpowers/specs/2026-12-05-font-size-tokens-design.md
git commit -m "feat(theme): add font size design tokens"
```

---

### Task 2: 替换 controls.css 与 ui 组件的硬编码字号

**Files:**
- Modify: `src/styles/controls.css`（9 处）
- Modify: `src/components/ui/DpSection.vue`（1 处）、`src/components/ui/DpRow.vue`（1 处）、`src/components/ui/ThemeCard.vue`（1 处）

**Interfaces:**
- Consumes: Task 1 的四个 token。
- Produces: 无（纯样式替换，选择器与结构不变）。

- [ ] **Step 1: 逐一替换（值→token 的对应关系固定，不得自行调整）**

controls.css：
- `.dp-select, .dp-input, .dp-number` 的 `font-size: 12px` → `var(--dp-font-sm, 12px)`
- `.dp-btn` 的 `12px` → `var(--dp-font-sm, 12px)`
- `.dp-icon-btn` 的 `15px` → `var(--dp-font-lg, 15px)`
- `.dp-icon-btn.is-text` 的 `12px` → `var(--dp-font-sm, 12px)`
- `.dp-chip` 的 `12px` → `var(--dp-font-sm, 12px)`
- `.dp-hint` 的 `11px` → `var(--dp-font-xs, 11px)`
- `.dp-message` 的 `12px` → `var(--dp-font-sm, 12px)`
- `.dp-btn.sm` 的 `11px` → `var(--dp-font-xs, 11px)`
- `.dp-choice` 的 `12px` → `var(--dp-font-sm, 12px)`

ui 组件：
- `DpSection.vue`（`.dp-section-title`）`13px` → `var(--dp-font-md, 13px)`
- `DpRow.vue`（`.dp-row`）`12px` → `var(--dp-font-sm, 12px)`
- `ThemeCard.vue`（`.card-name`）`11px` → `var(--dp-font-xs, 11px)`

- [ ] **Step 2: 断言这两个范围内无硬编码残留**

Run: `grep -rn "font-size" src/styles/controls.css src/components/ui | grep -v "var(--dp-font"`
Expected: 无输出

- [ ] **Step 3: 验证并提交**

Run: `pnpm test && pnpm build`
Expected: 全绿

```bash
git add src/styles/controls.css src/components/ui
git commit -m "refactor(theme): use font size tokens in controls and ui components"
```

---

### Task 3: 替换各 pane 字号并修复插件页层级倒挂

**Files:**
- Modify: `src/windows/settings/SettingsPage.vue`（2 处）、`GeneralPane.vue`、`AboutPane.vue`、`PetPane.vue`、`PanelPane.vue`、`PluginsPane.vue`（各补 1 处基准字号）、`ThemePane.vue`（2 处）

**Interfaces:**
- Consumes: Task 1 的四个 token；Task 2 已清理 controls.css/ui。

- [ ] **Step 1: SettingsPage 替换**

- `.nav-item` 的 `12px` → `var(--dp-font-sm, 12px)`
- `.pane-placeholder` 的 `12px` → `var(--dp-font-sm, 12px)`

- [ ] **Step 2: 五个 pane 根元素补基准字号（含倒挂修复）**

`GeneralPane` / `AboutPane` / `PetPane` / `PanelPane` / `PluginsPane` 的 `.pane` 规则各追加一行 `font-size: var(--dp-font-sm, 12px);`——PluginsPane 这一行就是层级倒挂的修复本体。

- [ ] **Step 3: ThemePane 替换**

- `.theme-pane` 的 `12px` → `var(--dp-font-sm, 12px)`（原来是唯一有基准字号的 pane，改为 token）
- `.menu-item` 的 `12px` → `var(--dp-font-sm, 12px)`

- [ ] **Step 4: 全范围断言**

Run: `grep -rn "font-size" src/styles src/components/ui src/windows/settings --include=*.vue --include=*.css | grep -v "var(--dp-font"`
Expected: 无输出（tokens.css 不在此 grep 范围内；定义在 Task 1 已断言）

Run: `grep -rhn "var(--dp-font" src/styles src/components/ui src/windows/settings`
Expected: 逐行核对——每处的 fallback 与 spec 的 token 定义值一致（xs→11px、sm→12px、md→13px、lg→15px），且 16 处替换点全部出现

- [ ] **Step 5: 验证并提交**

Run: `pnpm test && pnpm build`
Expected: 全绿

Run: `pnpm tauri dev` 手测清单——插件页：插件标题（12px/600）不再大于「已安装」块标题（13px/600）；各页 hint 明显小于正文；块标题与正文的层级肉眼可辨。

```bash
git add src/windows/settings
git commit -m "fix(settings): unify font sizes via tokens, restore plugin pane hierarchy"
```
