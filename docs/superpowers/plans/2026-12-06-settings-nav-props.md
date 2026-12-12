# SettingsNav 导航数据 Props 化 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `SettingsNav.vue` 内部的 `TabId` 类型和 `TABS` 数据移到父组件 `SettingsPage.vue`，`SettingsNav` 变为纯展示组件，通过 `tabs` prop 接收导航数据。

**Architecture:** 单一消费者（`SettingsPage.vue`），类型与数据随消费者走；`SettingsNav` 只保留 `active`/`tabs` 两个 props 和 `select` 事件，不持有业务数据。

**Tech Stack:** Vue 3 `<script setup lang="ts">`，Vitest + SSR renderToString 测试。

**Spec:** 无独立 spec 文件；设计结论来自会话确认（数据经 props 外部传入，类型移到 `SettingsPage.vue`）。

## Global Constraints

- 顺序固定：通用 → 主题 → 宠物 → 功能面板 → 模型 → 插件 → 关于（§8.6），共 7 项
- 图标 ligature 依次为：`tune, palette, pets, dashboard, psychology, extension, info`
- 保留 `data-testid="settings-tab-<id>"` 与 `aria-current` 行为
- 样式不变：Rounded 字体声明、is-active 样式、按钮结构均不动
- `SettingsPage.vue` 中 `initialTab` prop 的 `TabId` 类型来源需同步改

## Review Focus

- 空 `tabs` / 缺项：渲染 0/N 个按钮不报错（期望：不抛异常，按钮数 = tabs 长度）— Task 1 Step 1 覆盖
- `active` 不在 `tabs` 中：无 is-active 项（期望：0 个 is-active，不报错）— Task 1 Step 1 覆盖
- 图标顺序错位：tab id 与 icon ligature 必须成对对应 — Task 1 Step 3 断言成对出现

---

### Task 1: SettingsNav 改为 props 驱动并同步父组件与测试

**Files:**
- Modify: `src/windows/settings/layout/SettingsNav.vue`
- Modify: `src/windows/settings/SettingsPage.vue:31-35`
- Modify: `tests/windows/settings/layout/SettingsNav.test.ts`

**Interfaces:**
- Consumes: 无（首个任务）
- Produces: `SettingsNav.vue` props: `{ active: TabId; tabs: ReadonlyArray<{ id: TabId; label: string; icon: string }> }`；emits: `(e: 'select', id: TabId): void`。`TabId` 类型与 `TABS` 常量由 `SettingsPage.vue` 定义持有（`SettingsNav.vue` 不再导出）。

- [ ] **Step 1: 验证基线**

Run: `npx vitest run tests/windows/settings/layout/SettingsNav.test.ts`
记录结果。注意：现有断言 `font-variation-settings: 'FILL' 1` 与 `overflow: hidden` 在当前组件源码中并不存在，基线可能已红；若红，本任务一并修正断言使其反映真实样式（删掉组件中没有的这两条断言）。

- [ ] **Step 2: 修改测试 — 传入 tabs prop**

改写 `tests/windows/settings/layout/SettingsNav.test.ts`：
- 测试内定义与 `SettingsPage.vue` 相同的 `TABS` 数据（7 项，id/label/icon 如 Global Constraints 所列），通过 `h(SettingsNav, { active: 'theme', tabs: TABS })` 传入
- 新增两个用例：
  1. 空 `tabs`：`html.match(/<button/g)` 为 null 且渲染不抛错
  2. `active: 'nonexistent' as TabId`（如类型拦不住则 `as any`）：`html.match(/is-active/g)` 为 null
- 原 7 按钮/ligature/testid 用例保留，语义不变

- [ ] **Step 3: 运行测试确认失败**

Run: `npx vitest run tests/windows/settings/layout/SettingsNav.test.ts`
Expected: FAIL（组件仍用内部 TABS，`tabs` prop 未生效）

- [ ] **Step 4: 改造 `SettingsNav.vue`**

- 删除 `<script lang="ts">` 块中的 `TABS` 常量与 `TabId` 导出，改为 `import type { TabId } from '../SettingsPage.vue'`（或直接在 props 中内联引用，见 Step 5 类型定义）；模板 `v-for="tab in props.tabs"`
- props 改为：`defineProps<{ active: TabId; tabs: ReadonlyArray<{ id: TabId; label: string; icon: string }> }>()`
- emits、模板其余部分、`<style>` 全部不变

- [ ] **Step 5: 改造 `SettingsPage.vue`**

- 删除 `type TabId = import('./layout/SettingsNav.vue').TabId`，改为本地定义：
  ```ts
  export type TabId = 'general' | 'theme' | 'pet' | 'panel' | 'llm' | 'plugins' | 'about'
  export const TABS: ReadonlyArray<{ id: TabId; label: string; icon: string }> = [
    { id: 'general', label: '通用', icon: 'tune' },
    { id: 'theme', label: '主题', icon: 'palette' },
    { id: 'pet', label: '宠物', icon: 'pets' },
    { id: 'panel', label: '功能面板', icon: 'dashboard' },
    { id: 'llm', label: '模型', icon: 'psychology' },
    { id: 'plugins', label: '插件', icon: 'extension' },
    { id: 'about', label: '关于', icon: 'info' },
  ]
  ```
  （`<script setup>` 中用独立的 `<script lang="ts">` 块导出，模式同改造前的 SettingsNav.vue）
- 模板第 4 行改为 `<SettingsNav :active="active" :tabs="TABS" @select="active = $event" />`
- `TabId` 类型改为 `import('./SettingsPage.vue').TabId` 同文件内直接用本地类型即可
- 注意：`SettingsNav.vue` 若 `import type { TabId } from '../SettingsPage.vue'` 会形成父子循环引用——类型-only 导入无运行时副作用，可接受；若 lint 报循环依赖，则把 `TabId` 定义内联进 SettingsNav 的 props 类型字面量（`string` 联合重复一次），并在本步中做此决定

- [ ] **Step 6: 运行测试确认通过**

Run: `npx vitest run tests/windows/settings/layout/SettingsNav.test.ts`
Expected: PASS（含新增空 tabs / 未知 active 用例）

- [ ] **Step 7: 全量回归 + 类型检查**

Run: `npx vitest run && npx vue-tsc --noEmit`
Expected: 全部 PASS / 无类型错误（`SettingsPage.vue` 的 `TabId` 引用、`initialTab` prop 类型不受影响）

- [ ] **Step 8: Commit**

```bash
git add src/windows/settings/layout/SettingsNav.vue src/windows/settings/SettingsPage.vue tests/windows/settings/layout/SettingsNav.test.ts
git commit -m "refactor: SettingsNav 导航数据改为 props 外部传入"
```
