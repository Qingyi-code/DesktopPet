# 设置导航换回 Material Symbols 字体图标 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 重新引入 `material-symbols` 字体（本地打包），`SettingsNav.vue` 从"官方 path 雪碧图 + `<md-icon><svg>`"改为文档标准的 ligature 写法 `<md-icon>tune</md-icon>`，选中项 FILL 1。

**Architecture:** 字体经 npm 包 `material-symbols` 在 `src/main.ts` 全局导入（rounded 变量，本地 woff2）；`SettingsNav.vue` 删除内联雪碧图，图标名直接作为 `md-icon` 的 ligature 文本，通过 `--md-icon-font` 指到 Rounded，选中态用 `font-variation-settings: 'FILL' 1` 切实心。

**Tech Stack:** Vue 3 + `@material/web ^2.5.0`（`md-icon` 已注册）+ `material-symbols`（新增）+ vitest `renderToString`。

**Spec:** `docs/superpowers/specs/2026-12-06-settings-nav-m3-icon-rail-design.md`；本计划同时第三次修订 `docs/superpowers/specs/2026-12-06-material3-migration-design.md` 的图标约束行（改回"引入 Material Symbols Rounded"）。

## Global Constraints

- `@material/web` 固定 `^2.5.0`、按组件导入；`md-icon` 已在 `register.ts:8` 注册，无需新增注册。
- 字体必须本地打包（npm 包 + vite 处理 woff2），禁止 Google CDN `<link>`。
- 间距走 `--dp-space-*`；设置域禁止硬编码 `font-size: \d+px`（`tests/styles/typography.test.ts` 守门）——选中态 FILL 用 `font-variation-settings`，不动 font-size。
- 导航顺序与 `data-testid="settings-tab-<id>"` 不变；标签排版保持 `--md-sys-typescale-label-medium-*`。
- 雪碧图方案整体移除（symbol 定义、`.nav-sprite`、`.nav-item-icon` 的 svg 尺寸规则）。

## Review Focus

- `md-icon` 默认字体是 Outlined：必须显式设 `--md-icon-font: 'Material Symbols Rounded'`，否则形状是 Outlined 且无 FILL 轴提示——测试钉住该声明存在。
- 字体加载失败/未加载时 ligature 显示为文本（如 "dashboard"）会撑破 24px 容器：`.nav-item md-icon` 需 `overflow: hidden` 兜底——源码守门用例钉住。
- Vue 对 `md-icon` 内的文本节点即 ligature：SSR 断言 `>tune<` 等；不再有 `slot="icon"`/`<use>`/`<symbol`，断言其不存在。
- 嵌套按钮仍非法：图标在 `<button class="nav-item">` 内用 `md-icon`（非组件按钮）包裹，无交互元素嵌套。
- woff2 体积 5.4MB 重新进入构建产物：已由用户明确要求装回，接受。

---

### Task 1: 重新引入字体依赖并修订规范

**Files:**
- Modify: `package.json` / `pnpm-lock.yaml`（经 pnpm）
- Modify: `src/main.ts:1-3`
- Modify: `docs/superpowers/specs/2026-12-06-material3-migration-design.md`（当前三处"自绘 SVG（雪碧图 symbol + use）…字体已移除"行）

**Interfaces:**
- Produces: 全局可用 ligature 字体 `Material Symbols Rounded`（类 `material-symbols-rounded` 存在但导航不再依赖该类名）；Task 2 仅依赖字体已加载与 `--md-icon-font` 可用。

- [ ] **Step 1: 安装依赖**

```bash
pnpm add material-symbols
```

- [ ] **Step 2: `src/main.ts` 在 `import './styles/controls.css'` 后加一行**

```ts
import 'material-symbols/rounded.css'
```

- [ ] **Step 3: 修订规范三处约束行**：把"不引入 Material Symbols 字体；图标用自绘 SVG（如设置导航的雪碧图 symbol + use）/ 现有字形。（2026-12-06 修订：设置导航改自绘图标，字体已移除）"及另两处同口径行，改为"图标默认 Material Symbols Rounded 字体（npm 包 material-symbols，本地打包），`md-icon` 内用 ligature 文本；`md-icon` 不列入 UI Kit 保证。（2026-12-06 修订：设置导航装回字体）"。仅改文字口径，行数位置不变。

- [ ] **Step 4: 验证构建解析字体资源**

Run: `pnpm build`
Expected: 成功，产物含 material-symbols woff2 资源。

- [ ] **Step 5: Commit**

```bash
git add package.json pnpm-lock.yaml src/main.ts docs/superpowers/specs/2026-12-06-material3-migration-design.md
git commit -m "feat: 重新引入 Material Symbols Rounded 本地字体"
```

---

### Task 2: SettingsNav 换 ligature 图标

**Files:**
- Modify: `src/windows/settings/layout/SettingsNav.vue`
- Test: `tests/windows/settings/layout/SettingsNav.test.ts`

**Interfaces:**
- Consumes: Task 1 的全局字体；已注册的 `md-icon`；`TABS`（icon 字段即 ligature 名：tune/palette/pets/dashboard/psychology/extension/info）不变。

- [ ] **Step 1: 改测试（先失败）**

第二个用例替换为：

```ts
it('每个 tab 用 md-icon ligature 显示官方图标名，无雪碧图残留', async () => {
  const html = await renderToString(
    createSSRApp({ render: () => h(SettingsNav, { active: 'general' }) })
  )
  expect(html.match(/<md-icon/g)).toHaveLength(7)
  for (const ligature of ['tune', 'palette', 'pets', 'dashboard', 'psychology', 'extension', 'info']) {
    expect(html).toContain(`>${ligature}<`)
  }
  expect(html).not.toContain('<symbol')
  expect(html).not.toContain('<use')
  expect(html).not.toContain('slot="icon"')
})
```

另新增源码守门用例（同文件，读源文件字符串，模式同 spacing.test.ts）：

```ts
it('Rounded 字体声明与 FILL 选中态、溢出兜底齐全', () => {
  const src = readFileSync(
    fileURLToPath(new URL('../../../../src/windows/settings/layout/SettingsNav.vue', import.meta.url)),
    'utf8'
  )
  expect(src).toContain("--md-icon-font: 'Material Symbols Rounded'")
  expect(src).toMatch(/is-active[\s\S]*font-variation-settings: 'FILL' 1/)
  expect(src).toContain('overflow: hidden')
})
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm vitest run tests/windows/settings/layout/SettingsNav.test.ts`
Expected: FAIL（仍是雪碧图实现）。

- [ ] **Step 3: 改 `SettingsNav.vue`**

- 删除整个 `.nav-sprite` `<svg>` 块（含 7 个 symbol 与其注释）。
- 模板中 `<md-icon><svg …><use …/></svg></md-icon>` 改为 `<md-icon>{{ tab.icon }}</md-icon>`。
- 样式：删 `.nav-sprite` 与 `.nav-item-icon`；`.nav-item`（作用域到 `.settings-nav`）加 `--md-icon-font: 'Material Symbols Rounded';`；`.nav-item md-icon { overflow: hidden; }`；`.nav-item.is-active md-icon { font-variation-settings: 'FILL' 1; }`。其余（药丸、label token、hover）不动。

- [ ] **Step 4: 运行测试通过并全量验证**

Run: `pnpm vitest run tests/windows/settings/layout/SettingsNav.test.ts && pnpm test && pnpm build`
Expected: 目标 3 用例 PASS；全量套件全绿；构建成功且产物含 woff2。

- [ ] **Step 5: Commit**

```bash
git add src/windows/settings/layout/SettingsNav.vue tests/windows/settings/layout/SettingsNav.test.ts
git commit -m "feat: 设置导航图标换回 Material Symbols ligature（md-icon）"
```
