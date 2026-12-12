# 设置窗口导航改为 M3 Navigation Rail（图标按钮）实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 `SettingsPage.vue` 左侧文字标签导航改为 M3 Navigation Rail 形态：竖排 `md-icon-button`（Material Symbols Rounded 图标 + FILL 选中变体）+ 图标下方 `label-medium` 小字标签，选中态为 `secondary-container` 药丸。

**Architecture:** 新建 `SettingsNav.vue`（layout 目录）承载 TABS 数据、导航模板与样式；`SettingsPage.vue` 只保留 `active` 状态并消费该组件。图标经 npm 包 `material-symbols`（rounded 变量字体）本地离线渲染。

**Tech Stack:** Vue 3 `<script setup>` + `@material/web ^2.5.0`（已有）+ `material-symbols`（新增，含 woff2 字体文件）+ vitest `renderToString` 断言（项目既有测试模式）。

**Spec:** `docs/superpowers/specs/2026-12-06-settings-nav-m3-icon-rail-design.md`（本次短设计，随本计划交付）；并修订 `docs/superpowers/specs/2026-12-06-material3-migration-design.md` 中"不引入 Material Symbols 字体"的约束（用户已明确批准引入）。

## Global Constraints

- `@material/web` 版本固定 `^2.5.0`；按组件导入，不引 `all.js`（沿用原 M3 迁移规范）。
- 新依赖仅 `material-symbols` 一个；字体走本地打包（vite 处理 woff2），不引 CDN、不依赖网络。
- 间距一律走 `--dp-space-*` 刻度变量（`tests/styles/spacing.test.ts` 守门）。
- 设置窗口的 M3 默认密度 token（40px icon-button state layer 等）保留在 `SettingsPage.vue`，不得移动或删除（`spacing.test.ts` 的 RESTORE 列表守门）。
- 导航顺序固定：通用 → 主题 → 宠物 → 功能面板 → 模型 → 插件 → 关于（§8.6）。
- 保留 `data-testid="settings-tab-<id>"` 命名。

## Review Focus

- 字体未加载时图标显示为 ligature 文本（如 "tune"）：加载失败不应破坏布局，`font-display: block` 由包内 CSS 提供；测试断言 ligature 文本存在即可，不依赖字体渲染。
- `md-icon-button` 的 `selected` 属性与 `slot="selected"`：未提供 selected slot 内容时选中/未选中图标可能不切换——本计划必须同时提供两个 slot。
- 7 个 tab 语义相近（功能面板/插件、通用/宠物）：图标选择须可区分（映射见 Task 2），评审时逐个核对。
- SSR 渲染下 Vue 对自定义元素 boolean 属性 `false` 会移除属性：断言"恰好一个 `selected`"时须精确计数。
- 键盘可达性：`md-icon-button` 自带原生按钮语义与 focus 环，不得外层再包 `<button>`（嵌套按钮非法）。

---

### Task 1: 引入 material-symbols 字体并修订旧规范约束

**Files:**
- Modify: `package.json`（经 pnpm）、`pnpm-lock.yaml`
- Modify: `src/main.ts:1-3`（import 区）
- Modify: `docs/superpowers/specs/2026-12-06-material3-migration-design.md`（第 45、240、352 行的"不引入 Material Symbols"约束行）
- Create: `docs/superpowers/specs/2026-12-06-settings-nav-m3-icon-rail-design.md`（短设计文档，见执行时随附内容）

**Interfaces:**
- Produces: 全局可用的 CSS 类 `material-symbols-rounded`（ligature 图标写法 `<span class="material-symbols-rounded">icon_name</span>`）；后续 Task 的组件只写类名与 ligature 文本。

- [ ] **Step 1: 安装依赖**

```bash
pnpm add material-symbols
```

- [ ] **Step 2: 在 `src/main.ts` 顶部（`controls.css` 之后）加入字体样式导入**

```ts
import 'material-symbols/rounded.css'
```

- [ ] **Step 3: 修订 `2026-12-06-material3-migration-design.md` 中三处"不引入 Material Symbols 字体"约束行**：改为"图标默认 Material Symbols Rounded 字体（npm 包 material-symbols，本地打包）；`md-icon-button` 内用 ligature span，`md-icon` 不列入 UI Kit 保证"，并在每处行尾注明"（2026-12-06 修订：设置导航引入该字体）"。

- [ ] **Step 4: 验证构建解析字体资源**

Run: `pnpm build`
Expected: 构建成功，输出中包含 material-symbols 的 woff2 资源（无字体加载报错）。

- [ ] **Step 5: Commit**

```bash
git add package.json pnpm-lock.yaml src/main.ts docs/superpowers/specs/
git commit -m "feat: 引入 Material Symbols Rounded 本地字体并修订图标约束"
```

---

### Task 2: 新建 SettingsNav.vue（TABS + 图标 + 标签 + 选中态）

**Files:**
- Create: `src/windows/settings/layout/SettingsNav.vue`
- Test: `tests/windows/settings/layout/SettingsNav.test.ts`（`layout` 目录已存在）

**Interfaces:**
- Consumes: 全局注册的 `md-icon-button`（`register.ts`，SSR 测试中仅作为标签渲染）；Task 1 的 `material-symbols-rounded` 类。
- Produces: `export type TabId = 'general' | 'theme' | 'pet' | 'panel' | 'llm' | 'plugins' | 'about'`；`export const TABS: ReadonlyArray<{ id: TabId; label: string; icon: string }>`；组件 props `{ active: TabId }`，emits `(e: 'select', id: TabId)`。`SettingsPage.vue` 改从本组件导入 `TabId`。

图标映射（Material Symbols Rounded ligature 名）：
`general→tune`、`theme→palette`、`pet→pets`、`panel→dashboard`、`llm→psychology`、`plugins→extension`、`about→info`。

- [ ] **Step 1: 写失败测试**

```ts
import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingsNav from '../../../../src/windows/settings/layout/SettingsNav.vue'

it('导航渲染 7 个图标按钮且活跃项带 selected', async () => {
  const html = await renderToString(
    createSSRApp({ render: () => h(SettingsNav, { active: 'theme' }) })
  )
  expect(html.match(/<md-icon-button/g)).toHaveLength(7)
  expect(html.match(/ selected/g)).toHaveLength(1)
  expect(html).toContain('data-testid="settings-tab-theme"')
  expect(html).toContain('data-testid="settings-tab-general"')
})

it('每个 tab 有可区分的图标 ligature 与文字标签', async () => {
  const html = await renderToString(
    createSSRApp({ render: () => h(SettingsNav, { active: 'general' }) })
  )
  for (const ligature of ['tune', 'palette', 'pets', 'dashboard', 'psychology', 'extension', 'info']) {
    expect(html).toContain(`>${ligature}<`)
  }
  for (const label of ['通用', '主题', '宠物', '功能面板', '模型', '插件', '关于']) {
    expect(html).toContain(label)
  }
  expect(html).toContain('material-symbols-rounded')
})
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm vitest run tests/windows/settings/layout/SettingsNav.test.ts`
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现 `SettingsNav.vue`**

结构要点（签名/值已定，body 由实现者按此写）：
- `<script lang="ts">` 块导出 `TabId`、`TABS`（含上述 icon 映射）；`<script setup>` 定义 props/emits。
- 每个 tab 渲染：
```html
<div class="nav-item" :class="{ 'is-active': active === tab.id }">
  <md-icon-button
    :selected="active === tab.id"
    :aria-label="tab.label"
    :aria-current="active === tab.id ? 'page' : undefined"
    :data-testid="`settings-tab-${tab.id}`"
    @click="emit('select', tab.id)"
  >
    <span class="dp-icon material-symbols-rounded" aria-hidden="true">{{ tab.icon }}</span>
    <span slot="selected" class="dp-icon dp-icon--filled material-symbols-rounded" aria-hidden="true">{{ tab.icon }}</span>
  </md-icon-button>
  <span class="nav-label" aria-hidden="true">{{ tab.label }}</span>
</div>
```
- 样式（`.nav-item` 为普通 div，非按钮）：竖排 flex、居中、间距 `var(--dp-space-1, 4px)`；`.nav-label` 用 `--md-sys-typescale-label-medium-*`（0.75rem）；`.nav-item.is-active` 加 `border-radius: 999px; background: var(--md-sys-color-secondary-container, #e8def8);`，并设 `--md-icon-button-selected-icon-color: var(--md-sys-color-on-secondary-container, #1d192b);`；默认图标色 `--md-sys-color-on-surface-variant`；`.dp-icon--filled` 用 `font-variation-settings: 'FILL' 1;`；激活项 `font-weight: 600`。
- hover 态沿用 `var(--md-sys-color-surface-container, #f1f3f6)`。

- [ ] **Step 4: 运行测试通过**

Run: `pnpm vitest run tests/windows/settings/layout/SettingsNav.test.ts`
Expected: PASS（2 个用例）。

- [ ] **Step 5: Commit**

```bash
git add src/windows/settings/layout/SettingsNav.vue tests/windows/settings/layout/SettingsNav.test.ts
git commit -m "feat: 新增 M3 Navigation Rail 形态的 SettingsNav 组件"
```

---

### Task 3: SettingsPage.vue 接入导航并移除旧样式

**Files:**
- Modify: `src/windows/settings/SettingsPage.vue`（模板 4-16 行、脚本 42-58 行、样式 84-111 行）

**Interfaces:**
- Consumes: Task 2 的 `SettingsNav`（props `{ active: TabId }`，emits `select`）与导出的 `TabId`；`useSettings()` 不变。
- Produces: 行为不变——各 pane 切换逻辑、`data-testid="settings-pane-<id>"` 均保持。

- [ ] **Step 1: 修改 `SettingsPage.vue`**

- 删除本地 `TabId`/`Tab`/`TABS` 定义，改为 `import SettingsNav from './layout/SettingsNav.vue'` 并 `import type { TabId } from './layout/SettingsNav.vue'`（TABS 数据随组件走，页面不再需要）。
- 模板导航区替换为 `<SettingsNav :active="active" @select="active = $event" />`。
- 删除 `.settings-nav`、`.nav-item`、`.nav-item:hover`、`.nav-item.is-active` 样式；保留 `.settings-body`（`gap` 不变）与 `.settings-pane` 内全部密度 token（守门测试依赖）。
- `spacing.test.ts` 对 SettingsPage 的 RESTORE 断言不受影响，无需改动。

- [ ] **Step 2: 全量测试与类型检查**

Run: `pnpm test && pnpm build`
Expected: 全部通过（含 spacing 守门、contracts 结构测试）。

- [ ] **Step 3: 手动验收**

Run: `pnpm dev`，打开设置窗口确认：图标字体已渲染（非 ligature 文本）、选中项为紫色药丸 + 实心图标、7 项标签齐全、点击切换 pane 正常。

- [ ] **Step 4: Commit**

```bash
git add src/windows/settings/SettingsPage.vue
git commit -m "feat: 设置窗口左侧导航切换为 M3 图标 Navigation Rail"
```
