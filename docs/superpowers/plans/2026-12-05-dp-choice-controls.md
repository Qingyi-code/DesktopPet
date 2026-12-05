# 统一圆形打点控件（DpCheck/DpRadio）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把设置窗口里 5 处原生拟物风的 checkbox/radio 统一为同形「圆形打点」控件，封装成 `DpCheck`/`DpRadio` 包装组件。

**Architecture:** 组件内部保留原生 input（语义、键盘、无障碍不变），用 `appearance: none` 自绘 16px 圆形 + 选中内圆点；5 处使用点迁移到组件；controls.css 移除被吸收的 `.dp-check`/`.dp-radio`/`.dp-choice`。

**Tech Stack:** Vue 3.5 `<script setup>` + scoped CSS + vitest（`vue/server-renderer` renderToString）。

**Spec:** `docs/superpowers/specs/2026-12-05-dp-choice-controls-design.md`

## Global Constraints

- 不新增依赖；测试用 `vue/server-renderer`。
- 不改设置写入逻辑；`data-testid` 无涉及。
- 颜色走 token + fallback。
- 每个任务结束 `pnpm test` 全绿、`pnpm build` 通过。

## Review Focus

- 迁移后事件负载类型正确（DpCheck 的 `$event` 是 boolean，DpRadio 忽略或用 string）→ vue-tsc 钉住。
- 圆点控件必须仍可键盘操作（原生 input，`appearance: none` 不影响 focus）→ 结构测试断言 input 未被隐藏为 `display:none`。
- controls.css 清理不得误删 `.dp-range` → grep 验证。

---

### Task 1: DpCheck/DpRadio 组件（TDD）

**Files:** Create `src/components/ui/DpCheck.vue`、`src/components/ui/DpRadio.vue`、`src/components/ui/DpCheck.test.ts`、`src/components/ui/DpRadio.test.ts`

**Interfaces (Produces):**
- `DpCheck`：props `{ checked: boolean; disabled?: boolean }`；slot default（文字）；emits `change: [checked: boolean]`。渲染 `<label class="dp-choice"><input type="checkbox" class="dp-dot" ...><slot/></label>`。
- `DpRadio`：props `{ name: string; value: string; checked: boolean; disabled?: boolean }`；slot default；emits `change: [value: string]`。渲染 `<label class="dp-choice"><input type="radio" class="dp-dot" ...><slot/></label>`。
- 视觉（两者同形）：`.dp-dot` 16px 圆、`appearance: none`、border 1.5px `--dp-color-outline-variant`；`:checked` 边框 `--dp-color-primary` + `::before` 6px 实心圆点；hover 底色 `--dp-color-surface-container-high`；`:focus-visible` 2px 焦点环；`:disabled` opacity 0.45。

- [ ] Step 1: 写两组件失败测试（renderToString：slot 文本、checked/disabled 属性、input 未隐藏、radio 的 name/value）
- [ ] Step 2: `pnpm test src/components/ui` → FAIL（组件不存在）
- [ ] Step 3: 实现两组件
- [ ] Step 4: `pnpm test src/components/ui` → PASS
- [ ] Step 5: `pnpm test && pnpm build` 全绿，提交 `feat(settings): add DpCheck/DpRadio circular dot controls`

### Task 2: 迁移 5 处使用点

**Files:** Modify `src/windows/settings/PetPane.vue`、`PanelPane.vue`、`GeneralPane.vue`、`ThemePane.vue`

**Interfaces (Consumes):** Task 1 的 DpCheck/DpRadio。

- [ ] Step 1: PetPane 两处 DpCheck（`$event` 为 boolean，直接写入 patch）、PanelPane 一处 DpCheck
- [ ] Step 2: GeneralPane/ThemePane 单选组换 DpRadio（handler 原样，不需要 `$event`）
- [ ] Step 3: `pnpm test && pnpm build` 全绿；`grep -rn 'type="checkbox"\|type="radio"' src/windows/settings` 无输出
- [ ] Step 4: 提交 `refactor(settings): migrate checkbox/radio to DpCheck/DpRadio`

### Task 3: controls.css 清理与全量验证

**Files:** Modify `src/styles/controls.css`

- [ ] Step 1: accent-color 规则只留 `.dp-range`；删除 `.dp-choice` 规则
- [ ] Step 2: `grep -rn 'dp-check\|dp-radio\|dp-choice' src --include=*.vue --include=*.css` → 无输出
- [ ] Step 3: `pnpm test && pnpm build` 全绿
- [ ] Step 4: 提交 `chore(settings): drop obsolete dp-check/dp-radio/dp-choice classes`
