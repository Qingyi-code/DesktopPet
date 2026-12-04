# 主题系统与设置页视觉统一 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让用户能导入、选择、编辑、保存、导出主题，并让设置窗口完整跟随主题、原生控件统一成宿主风格。

**Architecture:** 主题是一份"默认打底 + 目标覆盖"的纯数据（`ThemeFile`）；设置里存"主题库 + 当前主题快照 + 来源 id + 脏标记"。所有合成/保存/删除/导入/导出都是 `src/theme/library.ts` 里的纯函数，UI 只负责渲染与调用；settings 变更照旧通过 `dp://settings-changed` 广播到每个 webview。设置页新增"主题"页签（卡片墙 + 配色编辑），其余页面的控件改走一份全局 `controls.css`。

**Tech Stack:** Vue 3 + TypeScript + Vitest；Tauri 2（Rust 侧两个对话框命令）；CSS 变量。

**Spec:** `docs/superpowers/specs/2026-12-04-theme-system-design.md`

## Global Constraints

- 颜色 token 共 14 个：`primary`、`on-primary`、`surface`、`on-surface`、`on-surface-variant`、`surface-container-lowest`、`surface-container-low`、`surface-container`、`surface-container-high`、`surface-container-highest`、`outline`、`outline-variant`、`error`、`success`。形状 token 3 个：`radius-sm`、`radius-md`、`radius-lg`。未知 token 丢弃并 warning。
- 主题 `id` 只允许 `[A-Za-z0-9._-]`、非空、不等于 `default`；保存生成的新 id 形如 `custom-1`。
- 主题文件上限 256 KB；导入只接受 `.json`；导出默认文件名 `<name>.json`。
- 设置里当前主题以**完整快照**保存；`currentTheme === null` 表示与默认一致。
- 所有设置写入必须走 `useSettings.update`（先落界面、失败回滚、广播 `dp://settings-changed`）。
- 颜色编辑只接受 `#rgb` / `#rrggbb`；圆角接受 `8px`（纯数字补 `px`），拒绝负数与非数字。
- 主题编辑的写盘时机：颜色用 `change` 事件，文本用失焦或回车——不要逐字符写盘。
- Rust 两个新命令必须是 `#[tauri::command(async)]`（同步命令跑在主线程，`blocking_*` 对话框会卡死窗口；见 `src-tauri/src/plugin_admin.rs` 的 `install_command_must_not_run_on_the_main_thread`）。

## Review Focus

- 应用一份只写了 `primary` 的导入主题后，其余 token 必须是默认值，而不是上一套主题的残留 → `library.test.ts` 的 `applyTheme` 用例。
- 来源是默认主题时保存必须新建条目，且默认主题永不被覆盖；重名必须拒绝 → `library.test.ts` 的 `saveCurrent` 用例。
- 深色主题下原生控件（下拉浮层、数字箭头、滚动条）仍是浅色 → 全局 `controls.css` 的 `color-scheme` 规则 + 手工验收清单（CSS 无法单测）。
- 用户在设置里强制深色后，插件 `theme.scheme()` 仍返回系统的 `light` → `scheme.test.ts` 的 `readScheme` 用例。
- 导入文件超限 / 非 JSON / 用户取消 → Rust 单测 + `theme-admin.test.ts` 的取消用例；这三种情况都不能改动当前主题。

---

### Task 1: token 白名单与 `success`

**Files:**
- Create: `src/theme/tokens.ts`
- Modify: `src/theme/compile.ts`、`src/theme/default.json`、`src/styles/tokens.css`
- Modify: `docs/plugin-api.md`、`docs/plugin-guide.md`
- Test: `src/theme/compile.test.ts`

**Interfaces:**
- Produces: `COLOR_TOKENS: readonly ColorToken[]`、`SHAPE_TOKENS: readonly ShapeToken[]`、`isColorToken(name: string): boolean`、`isShapeToken(name: string): boolean`，从 `src/theme/tokens.ts` 导出，后续任务与 `compile.ts` 使用。

- [ ] **Step 1: 写测试**

在 `src/theme/compile.test.ts` 追加：

```ts
import defaultThemeJson from './default.json'

it('成功色是合法 token，未知 token 被丢弃', () => {
  const { theme, warnings } = compileTheme(
    {
      $version: 1,
      id: 'x',
      name: 'X',
      schemes: {
        light: { colors: { success: '#123456', 'not-a-token': '#fff' } },
        dark: { colors: {} },
      },
    },
    builtin
  )
  expect(theme.schemes.light.colors.success).toBe('#123456')
  expect(theme.schemes.light.colors['not-a-token']).toBeUndefined()
  expect(warnings.join()).toContain('not-a-token')
})

it('内置主题两套都带 success', () => {
  const theme = defaultThemeJson as unknown as ThemeFile
  expect(theme.schemes.light.colors.success).toBeTypeOf('string')
  expect(theme.schemes.dark.colors.success).toBeTypeOf('string')
})
```

- [ ] **Step 2: 运行，确认红**

Run: `pnpm exec vitest run src/theme/compile.test.ts`
Expected: FAIL——`success` 落到 `builtin` 的旧值（`undefined`），且 `not-a-token` 被原样写进 colors。

- [ ] **Step 3: 实现白名单与 success**

`src/theme/tokens.ts`：

```ts
export const COLOR_TOKENS = [
  'primary', 'on-primary', 'surface', 'on-surface', 'on-surface-variant',
  'surface-container-lowest', 'surface-container-low', 'surface-container',
  'surface-container-high', 'surface-container-highest', 'outline',
  'outline-variant', 'error', 'success',
] as const
export type ColorToken = (typeof COLOR_TOKENS)[number]

export const SHAPE_TOKENS = ['radius-sm', 'radius-md', 'radius-lg'] as const
export type ShapeToken = (typeof SHAPE_TOKENS)[number]

const COLORS = new Set<string>(COLOR_TOKENS)
const SHAPES = new Set<string>(SHAPE_TOKENS)
export function isColorToken(name: string): boolean { return COLORS.has(name) }
export function isShapeToken(name: string): boolean { return SHAPES.has(name) }
```

`compile.ts` 的 `stringRecord` 拆成按白名单过滤的版本：颜色只收 `isColorToken` 的 key，shape 只收 `isShapeToken` 的 key，丢弃的 key 汇总进 `warnings`（一条，形如 `未知 token 已忽略：not-a-token`）。`default.json` 两套各加 `"success"`（浅色 `#2E6B45`、深色 `#7FD0A0`）；`tokens.css` 的 `:root` 加同名兜底值。

`docs/plugin-api.md` 的 token 清单改为 14 个颜色（补 `--dp-color-success`）与 3 个圆角，总数写作 17；`docs/plugin-guide.md` 里“16 个 token”“13 个颜色”的表述同步改成 17 / 14。

- [ ] **Step 4: 运行，确认绿**

Run: `pnpm exec vitest run src/theme/compile.test.ts src/services/plugin-docs.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/theme/tokens.ts src/theme/compile.ts src/theme/compile.test.ts src/theme/default.json src/styles/tokens.css docs/plugin-api.md docs/plugin-guide.md
git commit -m "feat(theme): whitelist tokens and add success color"
```

---

### Task 2: 设置字段与主题库纯函数

**Files:**
- Modify: `src/services/settings.ts`
- Test: `src/services/settings.test.ts`
- Create: `src/theme/library.ts`
- Test: `src/theme/library.test.ts`

**Interfaces:**
- Produces（后续任务全部依赖这些签名）：

```ts
export type General = Settings['general']
export function currentOf(general: General, builtin: ThemeFile): ThemeFile
export function effectiveOf(entry: ThemeFile, builtin: ThemeFile): ThemeFile
export function findEntry(general: General, id: string): ThemeFile | undefined
export function applyTheme(general: General, id: string, builtin: ThemeFile): General
export function updateToken(general: General, scheme: SchemeName, token: string, value: string, builtin: ThemeFile): General
export function resetToken(general: General, scheme: SchemeName, token: string, builtin: ThemeFile): General
export function resetAll(general: General): General
export function saveCurrent(general: General, name: string, builtin: ThemeFile): { general: General; error?: string }
export function deleteTheme(general: General, id: string): General
export function importTheme(general: General, entry: ThemeFile, builtin: ThemeFile): General
export function exportOf(general: General, id: string, builtin: ThemeFile): ThemeFile
export function serializeTheme(theme: ThemeFile): string
export function themeSlug(fileName: string): string
export function swatchesOf(theme: ThemeFile): { light: string[]; dark: string[] }
```

- [ ] **Step 1: 写设置字段测试**

在 `src/services/settings.test.ts` 追加：

```ts
it('旧设置缺主题字段时补默认值', () => {
  const merged = mergeSettings({ general: { themeId: 'default' } })
  expect(merged.general.themes).toEqual([])
  expect(merged.general.currentTheme).toBeNull()
  expect(merged.general.themeDirty).toBe(false)
})
```

- [ ] **Step 2: 运行，确认红**

Run: `pnpm exec vitest run src/services/settings.test.ts`
Expected: FAIL——`themes` 等字段为 `undefined`。

- [ ] **Step 3: 加字段**

`Settings['general']` 增加 `themes: ThemeFile[]`、`currentTheme: ThemeFile | null`、`themeDirty: boolean`；`DEFAULT_SETTINGS.general` 增加 `themes: []`、`currentTheme: null`、`themeDirty: false`。需要在 `settings.ts` 里 `import type { ThemeFile } from '../theme/types'`。

- [ ] **Step 4: 运行，确认绿**

Run: `pnpm exec vitest run src/services/settings.test.ts`
Expected: PASS。

- [ ] **Step 5: 写主题库测试**

新建 `src/theme/library.test.ts`（`builtin` 用两色 + 一个圆角的最小 `ThemeFile`，id 为 `'default'`）：

```ts
it('应用部分主题后，未写的 token 回默认', () => {
  const general = withThemes([{ $version: 1, id: 'x', name: 'X', schemes: { light: { colors: { primary: '#111' } }, dark: { colors: {} } } }])
  const next = applyTheme(general, 'x', builtin)
  expect(currentOf(next, builtin).schemes.light.colors.primary).toBe('#111')
  expect(currentOf(next, builtin).schemes.light.colors.surface).toBe(builtin.schemes.light.colors.surface)
  expect(next.themeDirty).toBe(false)
})

it('编辑只改指定 scheme，并置脏', () => {
  const next = updateToken(withThemes([]), 'dark', 'surface', '#000', builtin)
  expect(next.currentTheme?.schemes.dark.colors.surface).toBe('#000')
  expect(next.currentTheme?.schemes.light.colors.surface).toBe(builtin.schemes.light.colors.surface)
  expect(next.themeDirty).toBe(true)
})

it('单 token 恢复默认', () => {
  const edited = updateToken(withThemes([]), 'light', 'surface', '#000', builtin)
  const next = resetToken(edited, 'light', 'surface', builtin)
  expect(next.currentTheme?.schemes.light.colors.surface).toBe(builtin.schemes.light.colors.surface)
})

it('来源是默认时保存新建 custom-1，并拒绝重名', () => {
  const edited = updateToken(withThemes([]), 'light', 'surface', '#000', builtin)
  const saved = saveCurrent(edited, '我的主题', builtin)
  expect(saved.error).toBeUndefined()
  expect(saved.general.themes.map((t) => t.id)).toEqual(['custom-1'])
  expect(saved.general.themeId).toBe('custom-1')
  expect(saved.general.themeDirty).toBe(false)
  const dup = saveCurrent(applyTheme(saved.general, 'default', builtin), '我的主题', builtin)
  expect(dup.error).toContain('同名')
})

it('来源是库条目时保存覆盖它而不是新增', () => {
  const first = saveCurrent(updateToken(withThemes([]), 'light', 'surface', '#000', builtin), 'A', builtin).general
  const second = saveCurrent(updateToken(first, 'light', 'surface', '#222', builtin), 'B', builtin).general
  expect(second.themes).toHaveLength(1)
  expect(second.themes[0].id).toBe('custom-1')
  expect(second.themes[0].name).toBe('B')
})

it('删除当前来源：保留配色、来源回默认、置脏', () => {
  const saved = saveCurrent(updateToken(withThemes([]), 'light', 'surface', '#000', builtin), 'A', builtin).general
  const next = deleteTheme(saved, 'custom-1')
  expect(next.themes).toEqual([])
  expect(next.themeId).toBe('default')
  expect(currentOf(next, builtin).schemes.light.colors.surface).toBe('#000')
  expect(next.themeDirty).toBe(true)
})

it('导出默认主题时改写 id 与名字', () => {
  const exported = exportOf(withThemes([]), 'default', builtin)
  expect(exported.id).toBe('custom-default')
  expect(exported.name).toBe(`${builtin.name}（自定义）`)
  expect(exported.schemes.light.colors).toEqual(builtin.schemes.light.colors)
})

it('色卡取五个关键色，明暗各一排', () => {
  const swatches = swatchesOf(currentOf(withThemes([]), builtin))
  expect(swatches.light).toHaveLength(5)
  expect(swatches.dark).toHaveLength(5)
})

it('文件名规范化', () => {
  expect(themeSlug('午夜.json')).toBe('')
  expect(themeSlug('my.theme.json')).toBe('my.theme')
})
```

`withThemes(themes)` 是测试内的辅助函数，返回 `{ ...DEFAULT_SETTINGS.general, themes }`。

- [ ] **Step 6: 运行，确认红**

Run: `pnpm exec vitest run src/theme/library.test.ts`
Expected: FAIL——模块不存在 / 函数未定义。

- [ ] **Step 7: 实现 `library.ts`**

规则照 spec 的「语义」：

- `applyTheme`：`id === 'default'` 或找不到条目 → `themeId: 'default'`、`currentTheme: null`、`themeDirty: false`；否则 `currentTheme = effectiveOf(entry, builtin)`、`themeId: id`、`themeDirty: false`。
- `updateToken` / `resetToken`：基于 `currentOf` 深拷贝一份，写 `schemes[scheme].colors[token]` 或 `shape[token]`；`resetToken` 的值取 `builtin` 对应位置。`updateToken` 置 `themeDirty: true`。
- `resetAll`：`{ themeId: 'default', currentTheme: null, themeDirty: false }`（保留其它 general 字段）。
- `saveCurrent`：名称 `trim()` 后为空或与库内其它条目/内置主题同名 → 返回 `{ general, error }`；`themeId === 'default'` → 新 id `custom-<n>`（扫描 `^custom-(\d+)$` 取最大值 + 1）；否则覆盖 `themeId` 那一条。结果 `currentTheme` 是被保存的完整快照（`id`/`name` 已改写），`themeDirty: false`。
- `deleteTheme`：过滤掉该 id；若删的是 `themeId` → `themeId: 'default'`、`currentTheme` 原样、`themeDirty: true`。
- `importTheme`：同 id 替换否则 push；`themeId` 指向它，`currentTheme = effectiveOf(entry, builtin)`，`themeDirty: false`。
- `exportOf`：`default` → `{ ...builtin, id: 'custom-default', name: `${builtin.name}（自定义）` }`；否则 `effectiveOf(entry, builtin)`。
- `serializeTheme`：`JSON.stringify(theme, null, 2) + '\n'`。
- `themeSlug`：去 `.json` 后缀，非法字符换成 `-`，去首尾 `-`；全非法返回空串。
- `swatchesOf`：取 `['primary', 'surface', 'surface-container-high', 'on-surface', 'error']` 在对应 scheme 的值。

- [ ] **Step 8: 运行，确认绿**

Run: `pnpm exec vitest run src/theme/library.test.ts src/services/settings.test.ts`
Expected: PASS。

- [ ] **Step 9: 提交**

```bash
git add src/services/settings.ts src/services/settings.test.ts src/theme/library.ts src/theme/library.test.ts
git commit -m "feat(theme): add theme library state and pure operations"
```

---

### Task 3: 严格解析导入文件

**Files:**
- Modify: `src/theme/compile.ts`
- Test: `src/theme/compile.test.ts`

**Interfaces:**
- Produces: `parseThemeFile(raw: unknown, opts: { fallbackId: string }): { ok: true; theme: ThemeFile } | { ok: false; reason: 'not-object' | 'no-schemes' | 'bad-id' }`

- [ ] **Step 1: 写测试**

```ts
it('导入解析：合法文件保留部分 token', () => {
  const result = parseThemeFile(
    { $version: 1, id: 'x.y', name: 'X', schemes: { light: { colors: { primary: '#111' } } } },
    { fallbackId: 'file' }
  )
  expect(result.ok).toBe(true)
  if (result.ok) {
    expect(result.theme.id).toBe('x.y')
    expect(result.theme.schemes.light.colors.primary).toBe('#111')
    expect(result.theme.schemes.dark.colors).toEqual({})
  }
})

it('导入解析：坏输入各自报错', () => {
  expect(parseThemeFile('{{', { fallbackId: 'file' }).ok).toBe(false)
  expect(parseThemeFile({ id: 'x' }, { fallbackId: 'file' })).toEqual({ ok: false, reason: 'no-schemes' })
  expect(parseThemeFile({ id: 'default', schemes: {} }, { fallbackId: 'file' }).ok).toBe(false)
  expect(parseThemeFile({ id: '', schemes: {} }, { fallbackId: '' }).ok).toBe(false)
})

it('导入解析：缺 id 用文件名', () => {
  const result = parseThemeFile({ schemes: { light: { colors: {} } } }, { fallbackId: 'my-theme' })
  expect(result.ok && result.theme.id).toBe('my-theme')
})

it('导出的默认主题能被再解析（保存→分享→导入闭环）', () => {
  const exported = exportOf({ ...DEFAULT_SETTINGS.general }, 'default', builtin)
  const result = parseThemeFile(JSON.parse(serializeTheme(exported)), { fallbackId: 'file' })
  expect(result.ok).toBe(true)
})
```

这条用例要 `import { DEFAULT_SETTINGS } from '../services/settings'`、`import { exportOf, serializeTheme } from './library'`；`builtin` 用本文件已有的夹具（若没有，加一份最小 `ThemeFile`，id 为 `'default'`）。

- [ ] **Step 2: 运行，确认红**

Run: `pnpm exec vitest run src/theme/compile.test.ts`
Expected: FAIL——`parseThemeFile is not a function`。

- [ ] **Step 3: 实现**

`parseThemeFile` 只做格式校验与白名单过滤，**不**与内置主题合并（合并留在 `compileTheme`）；`schemes` 必须是对象，缺某个 scheme 时给空 colors；`name` 缺省等于 `id`；`$version` 固定写 1。`compileTheme` 内部改为复用同一套过滤函数，保证两条路径的白名单一致。

- [ ] **Step 4: 运行，确认绿**

Run: `pnpm exec vitest run src/theme/compile.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/theme/compile.ts src/theme/compile.test.ts
git commit -m "feat(theme): parse imported theme files strictly"
```

---

### Task 4: 应用、广播与跟随系统

**Files:**
- Create: `src/theme/scheme.ts`
- Modify: `src/theme/runtime.ts`
- Test: `src/theme/scheme.test.ts`、`src/theme/runtime.test.ts`

**Interfaces:**
- Produces：`subscribeScheme(cb: (scheme: SchemeName) => void): () => void`、`notifyScheme(scheme: SchemeName): void`、`readScheme(fallback: () => boolean): SchemeName`（`src/theme/scheme.ts`）。`createThemeRuntime` 的 `apply` 签名改为 `apply(theme: ThemeFile, mode: ColorMode): SchemeName`；`initThemeBridge` 新增可选依赖 `watchSystem?: (cb: () => void) => () => void`。

- [ ] **Step 1: 写测试**

`src/theme/scheme.test.ts`：

```ts
it('readScheme 优先读宿主生效的 data-scheme', () => {
  const scope = globalThis as unknown as { document?: unknown }
  scope.document = { documentElement: { dataset: { scheme: 'dark' } } }
  expect(readScheme(() => false)).toBe('dark')
  scope.document = { documentElement: { dataset: {} } }
  expect(readScheme(() => true)).toBe('dark')
  delete scope.document
})

it('订阅只收到通知里的 scheme，取消后不再收到', () => {
  const seen: string[] = []
  const off = subscribeScheme((scheme) => seen.push(scheme))
  notifyScheme('dark')
  off()
  notifyScheme('light')
  expect(seen).toEqual(['dark'])
})
```

`src/theme/runtime.test.ts` 追加：

```ts
it('同一 scheme 下换主题也要通知插件', () => {
  const applied: string[] = []
  const off = subscribeScheme((scheme) => applied.push(scheme))
  const runtime = createThemeRuntime({ builtin, systemDark: () => false, root: fakeRoot() })
  runtime.apply(builtin, 'light')
  runtime.apply(otherThemeSameScheme, 'light')
  off()
  expect(applied).toEqual(['light'])
})

it('重复应用同一主题不重复通知', () => {
  const applied: string[] = []
  const off = subscribeScheme(() => applied.push('x'))
  const runtime = createThemeRuntime({ builtin, systemDark: () => false, root: fakeRoot() })
  runtime.apply(builtin, 'light')
  runtime.apply(builtin, 'light')
  off()
  expect(applied).toHaveLength(1)
})
```

`fakeRoot()` 返回 `{ style: { setProperty: vi.fn(), removeProperty: vi.fn() }, dataset: {} }`。

- [ ] **Step 2: 运行，确认红**

Run: `pnpm exec vitest run src/theme/scheme.test.ts src/theme/runtime.test.ts`
Expected: FAIL——模块/函数不存在，或换主题不广播。

- [ ] **Step 3: 实现**

- `scheme.ts`：模块级 `Set` 订阅者；`readScheme` 读 `globalThis.document?.documentElement?.dataset?.scheme`，是 `'dark' | 'light'` 就用它，否则用 `fallback()`。
- `runtime.apply`：算出 `scheme` 与 `vars` 后构建签名 `scheme + '|' + 排序后的 name=value 串`；签名没变就直接返回（不写 DOM、不通知）；变了才写变量、设 `dataset.scheme`、调用 `notifyScheme(scheme)` 与 `onSchemeResolved`。
- `initThemeBridge`：初次用 `currentOf(settings.general, builtin)` 应用；`watchSystem` 存在时订阅，回调里重新读设置并仅在 `colorMode === 'system'` 时应用；`dispose` 一并退订。`deps.custom` 参数删除（主题库改由 `currentOf` 提供）。
- 同步改写 `runtime.test.ts` 里依赖旧签名的三个用例：`apply('gone', 'light')` 改成 `apply(builtin, 'light')`（回落逻辑已移到 `library.ts`，这里只断言写入变量与 `dataset.scheme`）；`custom: [custom]` + `apply('plain', 'dark')` 改成直接 `apply(custom, 'dark')` 并删掉 `custom` 选项；`dispose` 用例同样去掉 `custom`。新增的两个广播用例需要 `import { vi } from 'vitest'`（`fakeRoot` 里用 `vi.fn()` 也行，或沿用现有的函数实现）。

- [ ] **Step 4: 运行，确认绿**

Run: `pnpm exec vitest run src/theme/scheme.test.ts src/theme/runtime.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/theme/scheme.ts src/theme/scheme.test.ts src/theme/runtime.ts src/theme/runtime.test.ts
git commit -m "feat(theme): broadcast applied scheme and follow system mode"
```

---

### Task 5: 插件侧 `scheme()` 与 `onChange`

**Files:**
- Modify: `src/lib/card-context.ts:33-70`
- Test: 无新增文件（行为由 Task 4 的 `scheme.test.ts` 覆盖，`card-context` 只做接线）

**Interfaces:**
- Consumes: `readScheme`、`subscribeScheme`（Task 4）。

- [ ] **Step 1: 改接线**

`createThemeAccess` 里删掉 `window.matchMedia` 与它的事件监听；`scheme()` 返回 `readScheme(() => media.matches)`（`media` 只在 fallback 闭包里惰性创建，避免无 DOM 环境抛错）；`onChange` 改为 `subscribeScheme(() => cb())` 并把返回的退订函数接到 `onDispose`。

- [ ] **Step 2: 验证**

Run: `pnpm exec vue-tsc --noEmit`
Expected: exit 0。

- [ ] **Step 3: 提交**

```bash
git add src/lib/card-context.ts
git commit -m "fix(theme): report the applied scheme to plugins"
```

---

### Task 6: Rust 导入/导出命令

**Files:**
- Create: `src-tauri/src/theme_file.rs`
- Modify: `src-tauri/src/lib.rs`（模块声明 + `generate_handler!`）
- Test: `src-tauri/src/theme_file.rs` 内 `#[cfg(test)]`

**Interfaces:**
- Produces: `theme_import() -> Result<Option<PickedTheme>, String>`、`theme_export(name: String, contents: String) -> Result<Option<String>, String>`；`PickedTheme { name: String, contents: String }`。

- [ ] **Step 1: 写测试**

```rust
#[test]
fn rejects_oversized_theme() {
    assert!(check_size(MAX_THEME_BYTES as usize + 1).is_err());
    assert!(check_size(1024).is_ok());
}

#[test]
fn export_name_gets_json_suffix_once() {
    assert_eq!(json_file_name("午夜"), "午夜.json");
    assert_eq!(json_file_name("a.json"), "a.json");
}

#[test]
fn commands_must_not_run_on_the_main_thread() {
    let source = include_str!("theme_file.rs");
    assert!(source.contains("#[tauri::command(async)]"));
}
```

- [ ] **Step 2: 运行，确认红**

Run: `cargo test --manifest-path src-tauri/Cargo.toml theme_file`
Expected: FAIL——模块与函数不存在。

- [ ] **Step 3: 实现**

- `MAX_THEME_BYTES: u64 = 256 * 1024`；`check_size(len: usize) -> Result<(), String>`（错误文案 `主题文件超过 256 KB`）。
- `theme_import`：`#[tauri::command(async)]`，用 `app.dialog().file().add_filter("主题", &["json"]).blocking_pick_file()`（照 `plugin_admin::plugin_install` 的写法，异步命令里才允许阻塞对话框）；取消 → `Ok(None)`；读文件 → `check_size` → UTF-8 解码 → `Ok(Some(PickedTheme { name, contents }))`，`name` 取文件名。
- `theme_export`：`#[tauri::command(async)]`，先 `check_size(contents.len())`，`app.dialog().file().add_filter("主题", &["json"]).set_file_name(json_file_name(&name)).blocking_save_file()`，取消 → `Ok(None)`，成功把 `into_path()` 后的路径转成字符串返回。
- `lib.rs` 注册 `theme_file::theme_import`、`theme_file::theme_export`。

- [ ] **Step 4: 运行，确认绿**

Run: `cargo test --manifest-path src-tauri/Cargo.toml theme_file`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src-tauri/src/theme_file.rs src-tauri/src/lib.rs
git commit -m "feat(theme): import and export theme files off the main thread"
```

---

### Task 7: 前端命令封装

**Files:**
- Create: `src/services/theme-admin.ts`
- Test: `src/services/theme-admin.test.ts`

**Interfaces:**
- Produces：`importThemeFile(invokeFn?): Promise<{ name: string; contents: string } | null>`、`exportThemeFile(name: string, contents: string, invokeFn?): Promise<string | null>`。

- [ ] **Step 1: 写测试**

```ts
it('取消返回 null', async () => {
  const invokeFn = vi.fn().mockResolvedValue(null)
  await expect(importThemeFile(invokeFn)).resolves.toBeNull()
  await expect(exportThemeFile('a', '{}', invokeFn)).resolves.toBeNull()
})

it('调用失败转成中文错误', async () => {
  const invokeFn = vi.fn().mockRejectedValue(new Error('boom'))
  await expect(importThemeFile(invokeFn)).rejects.toThrow('主题文件读取失败')
  await expect(exportThemeFile('a', '{}', invokeFn)).rejects.toThrow('主题文件写入失败')
})
```

- [ ] **Step 2: 运行，确认红**

Run: `pnpm exec vitest run src/services/theme-admin.test.ts`
Expected: FAIL——模块不存在。

- [ ] **Step 3: 实现**

两个函数各自 `try { const value = await invokeFn('theme_import'|'theme_export', args) ... } catch (err) { throw new Error('主题文件读取失败：' + String(err)) }`；返回值形状不合法（既不是 null 也不是对象/字符串）按 `null` 处理。

- [ ] **Step 4: 运行，确认绿**

Run: `pnpm exec vitest run src/services/theme-admin.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/services/theme-admin.ts src/services/theme-admin.test.ts
git commit -m "feat(theme): wrap theme file commands for the settings UI"
```

---

### Task 8: 主题页（卡片墙 + 配色编辑）

**Files:**
- Create: `src/windows/settings/ThemePane.vue`
- Modify: `src/windows/settings/SettingsPage.vue`、`src/windows/settings/GeneralPane.vue`

**Interfaces:**
- Consumes: `library.ts` 全部函数（Task 2）、`parseThemeFile`（Task 3）、`importThemeFile` / `exportThemeFile`（Task 7）、`useSettings().update`。
- Produces: 设置页可达的"主题"页签；`ThemePane` 的 props 为 `{ settings: Settings }`，事件为 `update: [patch: SettingsPatch]`（与其它 pane 一致）。

- [ ] **Step 1: 建 `ThemePane.vue`**

结构（细节类名自定，行为必须一致）：

- 卡片墙：`THEMES = [{ ...builtin, id: 'default' }, ...settings.general.themes]`，每张卡渲染 `swatchesOf(effectiveOf(theme, builtin))` 的两排色块 + 名字；`settings.general.themeId === theme.id` 的卡加描边与 ✓；`themeDirty` 时当前卡名字旁一个圆点。`builtin` 由 `import defaultThemeJson from '../../theme/default.json'` 再 `as unknown as ThemeFile` 得到（与 `runtime.ts` 的用法一致）。
- 左键卡片：`themeDirty` 时先 `window.confirm('当前修改未保存，继续会覆盖')`，确认后 `emit('update', { general: applyTheme(settings.general, id, builtin) })`。
- 右键卡片：自绘菜单（固定在光标位置，`window.addEventListener('click', close, { once: true })` 关闭）；`默认` 的删除项 `disabled`。删除前 `window.confirm`；导出先 `exportOf` 再 `exportThemeFile(exported.name, serializeTheme(exported))`，成功把路径写进页内提示。
- 导入卡：`importThemeFile()` → `parseThemeFile(JSON.parse(contents), { fallbackId: themeSlug(fileName) })`；`ok: false` 或非 ASCII 空 id 时把中文原因写进提示；成功且同 id 已存在时 `window.confirm` 覆盖；然后 `emit('update', { general: importTheme(...) })`。JSON.parse 抛错也走提示。
- 明暗：三个 radio，`update({ general: { colorMode } })`。
- 配色区：`[浅色|深色]` 切换编辑哪一个 scheme；每个颜色一行（`input type=color` + hex 文本，`change`/`blur`/回车提交，非法值标红不提交）；每个圆角一行（文本，`8px` 规则）；每行 ↺ 调 `resetToken`；右上"整套恢复默认"调 `resetAll`。
- 保存：配色标题右侧按钮，`disabled = !themeDirty`；点击展开名称行（默认值：`themeId === 'default' ? '我的主题' : 对应条目名`），确定 → `saveCurrent(general, name, builtin)`，有 `error` 就显示在行内，否则 `emit('update', { general: saved.general })` 并把提示写成"已保存到主题库"。
- 所有 `emit('update', { general })` 传的都是 `library.ts` 返回的完整 general 对象（`SettingsPatch.general` 是 Partial，允许整份传）。
- 非 hex 值：`/^#[0-9a-f]{3}([0-9a-f]{3})?$/i` 不匹配时，色块 `disabled`、文本框 `readonly`，旁边提示"用 hex 覆盖或 ↩ 恢复默认"。

- [ ] **Step 2: 接线**

`SettingsPage.vue`：`TabId` 增加 `'theme'`；`TABS` 在"通用"后插入 `{ id: 'theme', label: '主题' }`；`<ThemePane v-else-if="active === 'theme'" :settings="settings" @update="update" />`。

`GeneralPane.vue`：删除"主题"下拉与"明暗模式"两行及相关脚本（`THEMES`、`MODES`、`onThemeChange`、未使用的 `props` 处理）。

- [ ] **Step 3: 验证**

Run: `pnpm exec vue-tsc --noEmit && pnpm test`
Expected: exit 0，全部测试通过。

- [ ] **Step 4: 手工验收（真实窗口，逐条记录）**

1. 打开设置 → 主题，默认卡带 ✓，色块与当前界面一致。
2. 右键默认卡 → 导出，得到 `默认（自定义）.json`，内容 `id` 为 `custom-default`。
3. 改浅色 `primary` → 面板/宠物/设置立刻变色；出现圆点与"未保存"提示。
4. 点保存 → 输入"我的主题" → 卡片墙多一张，✓ 移到新卡，圆点消失。
5. 再改颜色并保存 → 卡片不增多，改的是"我的主题"。
6. 右键"我的主题" → 导出 → 导入这个文件 → 覆盖确认；卡片不变但配色回到导出时。
7. 导入一份只写 `primary` 的 JSON → 其余颜色回到默认（不是上一套）。
8. 删除"我的主题" → 当前配色保留、来源回默认、出现未保存圆点。
9. 切"深色" → 下拉浮层、数字输入、滚动条都是深色（Task 9 完成后复核）。

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/ThemePane.vue src/windows/settings/SettingsPage.vue src/windows/settings/GeneralPane.vue
git commit -m "feat(settings): theme card wall with save, import and export"
```

---

### Task 9: 设置页控件统一

**Files:**
- Create: `src/styles/controls.css`
- Modify: `src/main.ts`（引入顺序在 `tokens.css` 之后）
- Modify: `src/windows/settings/{GeneralPane,PetPane,PanelPane,PluginsPane,AboutPane}.vue`

**Interfaces:**
- Produces: 全局类 `.dp-select`、`.dp-input`、`.dp-number`、`.dp-radio`、`.dp-range`、`.dp-btn`、`.dp-btn.danger`；`:root[data-scheme='dark'] { color-scheme: dark }`、`:root { color-scheme: light }`。

- [ ] **Step 1: 写 `controls.css`**

- `color-scheme` 两条规则（`light` 默认，`data-scheme='dark'` 覆盖）。
- `.dp-select`：`appearance: none`；`background: var(--dp-color-surface-container-lowest)`；`color: var(--dp-color-on-surface)`；`border: 1px solid var(--dp-color-outline-variant)`；`border-radius: var(--dp-shape-radius-sm)`；高度 32px；右侧箭头用 `background-image` 的内联 SVG（`currentColor` 不可用于 data URI，用 `var(--dp-color-on-surface-variant)` 的固定 SVG 或 mask）。
- `.dp-input` / `.dp-number`：同样底色/边框/圆角；`.dp-number` 隐藏 spinner（`appearance: textfield` + `::-webkit-inner-spin-button` 等）。
- `.dp-radio`：`accent-color: var(--dp-color-primary)`。
- `.dp-range`：`accent-color: var(--dp-color-primary)`。
- `.dp-btn`：`background: var(--dp-color-surface-container-high)`、`color: var(--dp-color-on-surface)`、圆角 `sm`、高度 32px；`.dp-btn.danger` 用 `--dp-color-error` 文字。

- [ ] **Step 2: 各页改用新类并删重复样式**

各 pane 里 `class="select"` → `class="dp-select"`，数字输入加 `dp-number`，按钮加 `dp-btn`（危险操作用 `dp-btn danger`）；删掉 scoped 里的 `.select`、`select`、`input[type='number']` 规则，保留布局相关的（宽度、flex）。`PanelPane`/`PluginsPane` 的 `#2c7a4b` 换成 `var(--dp-color-success)`。

- [ ] **Step 3: 验证**

Run: `grep -rn "#2c7a4b" src || echo clean`（期望 `clean`）、`grep -rn "appearance" src/windows/settings || echo clean`（期望 `clean`）、`pnpm exec vue-tsc --noEmit && pnpm build`
Expected: 两个 grep 都是 `clean`，构建成功。

- [ ] **Step 4: 手工验收**

浅色与深色各看一遍：设置页下拉展开、数字输入箭头、radio、滑块、按钮；切换主题后控件底色/边界/文字一起变；滚动条跟随明暗。

- [ ] **Step 5: 提交**

```bash
git add src/styles/controls.css src/main.ts src/windows/settings
git commit -m "feat(settings): unify native control styling with theme tokens"
```

---

### Task 10: 全量验证

**Files:** 无

- [ ] **Step 1: 前端**

Run: `pnpm test && pnpm exec vue-tsc --noEmit && pnpm build`
Expected: 全绿，构建成功。

- [ ] **Step 2: Rust**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: 全绿。

- [ ] **Step 3: 读一遍新增的几个界面状态**

只检查测试覆盖不到的：导入失败的中文原因是否说人话、右键菜单在窗口边缘是否会被裁掉、卡片墙在窄窗口下是否换行正常、`themeDirty` 圆点是否只出现在当前卡。
