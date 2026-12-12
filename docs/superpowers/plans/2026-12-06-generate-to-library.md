# 生成主题入库化 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 生成主题改为"命名后入库并立即应用"，删除"将当前配色保存到主题库"按钮、themeDirty UI 与主题页顶部提示条。

**Architecture:** `library.ts` 新增 `addGeneratedTheme`（生成配色 → 校验名称 → 入库 → 应用），删除以"覆盖当前主题"为前提的 `regenerateTheme/saveCurrent/updateShape/resetShape`；`ThemeGenerateDialog` 加名称输入并通过 `submit(source, name): Promise<string | null>` 提交（错误返回字符串就地显示，null 才关闭）；`ThemePane/ThemeCard` 拆掉 notice、保存表单与脏状态 UI，删除使用中的主题改为经 `applyTheme` 回默认配色。

**Tech Stack:** Vue 3 `<script setup>` + TS、@material/web、vitest（SSR `renderToString` + jsdom 挂载，与 `M3Slider.test.ts` / `M3Dialog.test.ts` 同风格）。

**Spec:** `docs/superpowers/specs/2026-12-06-generate-to-library-design.md`

## Global Constraints

- 测试命令 `npm test`；组件测试沿用项目风格：SSR `renderToString`，交互用 jsdom（`// @vitest-environment jsdom` + `createApp` 手动挂载，见 `M3Slider.test.ts`）。
- 名称查重文案保持旧文案逐字不变：`名称不能为空`、`已有同名主题：${name}`（`library.ts:151-157` 现值）。
- `themeDirty/currentTheme` 设置字段保留（运行时仍写 currentTheme 快照），只是不再进 UI；`commit` 后的落盘链路（useSettings → saveSettings → dp://settings-changed）不变。
- UI 文案中文；提交信息 conventional commits。
- 需求方已确认：生成入库成功后不弹任何提示；删除使用中的主题直接回默认配色。

## Review Focus

1. 名称查重必须覆盖内置主题名「默认」与纯空格输入——期望：报 `已有同名主题：默认` / `名称不能为空`。测试：Task 1「拒绝重名」用例。
2. 入库主题的配色必须取 `generateColors(source, scheme)` 全表（应用后不能露出内置默认色）。测试：Task 1 用 `generateColors` 期望值比对 light/dark primary。
3. 删除"使用中"的主题后必须回到**默认主题配色**（currentTheme 归 null），不能残留被删主题的色。测试：Task 1 `deleteTheme` 用例。
4. 对话框提交失败（重名）必须**留在打开状态**并把错误就地渲染；成功才关闭。测试：Task 2 jsdom 点击用例（错误路径 + 成功路径各一）。
5. 生成对话框关闭后重开，名称输入与草稿必须从当前主题 source 重新初始化，不残留上次输入。测试：Task 2 两次不同 source 渲染比对（沿用现有"换主题重开不残留上次草稿"用例的写法）。

---

### Task 1: library 层——addGeneratedTheme 与脏函数清理

**Files:**
- Modify: `src/theme/library.ts`
- Modify: `src/theme/library.test.ts`

**Interfaces:**
- Consumes: 现有 `generateColors(source, scheme)`（`./generate`）、`nextCustomId/effectiveOf/applyTheme`（模块内私有/已有导出）。
- Produces: `addGeneratedTheme(general: General, source: ThemeSource, name: string, builtin: ThemeFile): { general: General; error?: string }`；`deleteTheme(general: General, id: string, builtin: ThemeFile): General`（新增第三参）。Task 2 的 `submitGenerate` 依赖这两个签名；`regenerateTheme/saveCurrent/updateShape/resetShape` 从导出中消失。

- [ ] **Step 1: 写失败测试**（`library.test.ts`）

删除以下用例（它们依赖被移除的函数/旧语义）：`形状编辑只改 shape 并置脏`、`形状恢复默认`、`非法形状 token 直接返回原对象`、`重新生成覆盖两套角色表并更新 source`、`来源是默认时保存新建 custom-1，并拒绝重名`、`来源是库条目时保存覆盖它而不是新增`、`删除当前来源：保留配色、来源回默认、置脏`、`来源指向库条目但快照丢失时保存新建而不是覆盖`。同步更新顶部 import（去掉 `regenerateTheme/resetShape/saveCurrent/updateShape`，加 `addGeneratedTheme`）。

`设置被 Vue 包成响应式后仍能读写当前主题` 用例改用新函数构造状态：

```ts
it('设置被 Vue 包成响应式后仍能读写当前主题（代理不能交给 structuredClone）', () => {
  const generated = reactive(
    addGeneratedTheme(withThemes([]), builtin.source, 'A', builtin).general
  )
  expect(() => currentOf(generated, builtin)).not.toThrow()
  expect(currentOf(generated, builtin).shape?.['radius-md']).toBe('14px')
})
```

新增用例：

```ts
describe('addGeneratedTheme', () => {
  const source = { seed: '#FF0000', variant: 'vibrant' as const, contrast: 0.5 as const }

  it('生成明暗两套配色入库并应用', () => {
    const next = addGeneratedTheme(withThemes([]), source, '我的主题', builtin)
    expect(next.error).toBeUndefined()
    expect(next.general.themes.map((t) => t.id)).toEqual(['custom-1'])
    expect(next.general.themes[0].name).toBe('我的主题')
    expect(next.general.themes[0].source).toEqual(source)
    expect(next.general.themeId).toBe('custom-1')
    expect(next.general.currentTheme?.schemes.light.colors.primary).toBe(
      generateColors(source, 'light').primary
    )
    expect(next.general.currentTheme?.schemes.dark.colors.primary).toBe(
      generateColors(source, 'dark').primary
    )
    expect(next.general.themeDirty).toBe(false)
  })

  it('空名与纯空格拒绝', () => {
    expect(addGeneratedTheme(withThemes([]), source, '', builtin).error).toBe('名称不能为空')
    expect(addGeneratedTheme(withThemes([]), source, '   ', builtin).error).toBe('名称不能为空')
  })

  it('拒绝与现有条目及内置主题重名', () => {
    const general = addGeneratedTheme(withThemes([]), source, 'A', builtin).general
    expect(addGeneratedTheme(general, source, 'A', builtin).error).toContain('同名')
    expect(addGeneratedTheme(withThemes([]), source, builtin.name, builtin).error).toContain('同名')
  })

  it('连续添加 id 递增', () => {
    const first = addGeneratedTheme(withThemes([]), source, 'A', builtin).general
    const second = addGeneratedTheme(first, source, 'B', builtin)
    expect(second.general.themes.map((t) => t.id)).toEqual(['custom-1', 'custom-2'])
    expect(second.general.themeId).toBe('custom-2')
  })
})

describe('deleteTheme', () => {
  it('删除使用中的主题：回默认主题配色，不残留被删主题的色', () => {
    const generated = addGeneratedTheme(withThemes([]), builtin.source, 'A', builtin).general
    const next = deleteTheme(generated, 'custom-1', builtin)
    expect(next.themes).toEqual([])
    expect(next.themeId).toBe('default')
    expect(next.currentTheme).toBeNull()
  })

  it('删除非使用中的主题：只删条目，应用中的不动', () => {
    const generated = addGeneratedTheme(withThemes([]), builtin.source, 'A', builtin).general
    const next = deleteTheme(generated, 'custom-1' === generated.themeId ? 'x' : generated.themeId, builtin)
    expect(next.themes).toEqual([])
    expect(next.themeId).toBe('custom-1')
  })
})
```

（`deleteTheme` 第二个用例的写法有歧义，直接写成清晰版：先造两个主题、应用第二个、删第一个。）

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/theme/library.test.ts`
Expected: FAIL（`addGeneratedTheme` 未导出；旧用例若尚未删干净会连带报错）

- [ ] **Step 3: 实现 `library.ts`**

新增（放在 `nextCustomId` 之后）：

```ts
export function addGeneratedTheme(
  general: General,
  source: ThemeSource,
  name: string,
  builtin: ThemeFile
): { general: General; error?: string } {
  const trimmed = name.trim()
  if (!trimmed) return { general, error: '名称不能为空' }
  const taken = general.themes.some((theme) => theme.name === trimmed)
  if (taken || trimmed === builtin.name) return { general, error: `已有同名主题：${trimmed}` }
  const entry: ThemeFile = {
    $version: 2,
    id: nextCustomId(general.themes),
    name: trimmed,
    source,
    ...(builtin.shape ? { shape: clone(builtin.shape) } : {}),
    schemes: {
      light: { colors: generateColors(source, 'light') },
      dark: { colors: generateColors(source, 'dark') },
    },
  }
  return { general: { ...importTheme(general, entry, builtin) } }
}
```

（`importTheme` 已实现"追加 + 应用 + currentTheme 快照"，直接复用；若 `importTheme` 的同名覆盖行为带来不需要的语义，改为显式 append + applyTheme。）

`deleteTheme` 加 `builtin` 参数，删除使用中的主题改为回默认配色：

```ts
export function deleteTheme(general: General, id: string, builtin: ThemeFile): General {
  const themes = general.themes.filter((theme) => theme.id !== id)
  if (general.themeId !== id) return { ...general, themes }
  return applyTheme({ ...general, themes }, BUILTIN_ID, builtin)
}
```

整段删除 `updateShape/resetShape/regenerateTheme/saveCurrent` 四个函数及其注释；`isShapeToken` 若因此不再被引用，连同 import 一并清理。

- [ ] **Step 4: 跑测试确认通过**

Run: `npm test -- src/theme/library.test.ts`
Expected: PASS

- [ ] **Step 5: 全量测试 + 类型检查（ThemePane 此时可能编译报错，若报 `regenerateTheme/saveCurrent/updateShape/resetShape` 缺失，属于 Task 2/3 的范围，先在本任务内把 ThemePane/ThemeGenerateDialog 对这四个符号的引用改为最小可用接线，保证全量绿后提交；改动记录到台账）**

Run: `npm test && npx vue-tsc --noEmit`
Expected: PASS / 无错误

- [ ] **Step 6: Commit**

```bash
git add src/theme/library.ts src/theme/library.test.ts src/windows/settings/ThemePane.vue src/windows/settings/ThemeGenerateDialog.vue
git commit -m "feat: 主题库新增 addGeneratedTheme，删除覆盖式生成与另存逻辑"
```

---

### Task 2: 生成对话框——名称输入与入库提交

**Files:**
- Modify: `src/windows/settings/ThemeGenerateDialog.vue`
- Modify: `src/windows/settings/ThemeGenerateDialog.test.ts`
- Modify: `src/windows/settings/ThemePane.vue`（仅 submitGenerate 接线与 Teleport props）

**Interfaces:**
- Consumes: Task 1 的 `addGeneratedTheme(general, source, name, builtin): { general; error? }`。
- Produces: `ThemeGenerateDialog` props 变为 `{ source: ThemeSource; submit: (source: ThemeSource, name: string) => Promise<string | null> }`；`themeDirty` prop 删除。`submitGenerate(source, name)` 供 Task 3 复用。

- [ ] **Step 1: 写失败测试**（`ThemeGenerateDialog.test.ts`）

现有两个 SSR 用例去掉 `themeDirty` prop；新增断言与 jsdom 交互用例：

```ts
it('提供名称输入与入库按钮', async () => {
  const html = await render(source)
  expect(html).toContain('主题名称')
  expect(html).toContain('添加到主题库')
  expect(html).not.toContain('重新生成')
})

it('提交失败留在对话框并就地显示错误，成功才关闭', async () => {
  // @vitest-environment jsdom 由文件级 pragma 决定；本文件改用 jsdom 后 SSR 用例改走 renderToString 仍可用
  const container = document.createElement('div')
  let submitCalls = 0
  const app = createApp({
    render: () =>
      h(ThemeGenerateDialog, {
        source,
        submit: async () => {
          submitCalls += 1
          return submitCalls === 1 ? '已有同名主题：我的主题' : null
        },
        close: () => {
          closed = true
        },
      }),
  })
  let closed = false
  app.mount(container)
  const dialog = container
  const buttons = [...dialog.querySelectorAll('md-filled-button')]
  buttons[0].dispatchEvent(new Event('click', { bubbles: true }))
  await nextTick()
  await nextTick()
  expect(container.textContent).toContain('已有同名主题：我的主题')
  expect(closed).toBe(false)
  buttons[0].dispatchEvent(new Event('click', { bubbles: true }))
  await nextTick()
  await nextTick()
  expect(closed).toBe(true)
})
```

注意：`regenerate` 会先做种子色校验——`source.seed` 是合法 hex，草稿即 source，不会被拦。文件头加 `// @vitest-environment jsdom`（`renderToString` 在 jsdom 下同样可用）。

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/windows/settings/ThemeGenerateDialog.test.ts`
Expected: FAIL（无「主题名称」/按钮文案还是「重新生成」/点击无效果）

- [ ] **Step 3: 实现**

`ThemeGenerateDialog.vue`：
- props 改 `{ source: ThemeSource; submit: (source: ThemeSource, name: string) => Promise<string | null> }`；删 `themeDirty`。
- script 加 `const name = ref('')`；`errorText = ref('')`（取代散落的 invalid 提示位置不变，种子色错误仍走 invalid）。
- 模板：成功色行之后加名称行 `<DpRow label="主题名称"><M3TextField class="hex-input" :model-value="name" type="text" ariaLabel="主题名称" placeholder="主题名称" @update:model-value="name = $event" /></DpRow>`，其下 `<span v-if="errorText" class="dp-message error">{{ errorText }}</span>`；按钮文案 `添加到主题库`；`sourceSummary` 与"当前：种子…"提示删除。
- `regenerate()`：去掉 `themeDirty` 确认；hex 校验通过后 `const error = await props.submit({ ...draft, seed: draft.seed.trim() }, name.value)`；`error === null` → `props.close()`，否则 `errorText.value = error`。`Object.assign(draft, source)` 删除（成功即关闭）。
- 删除不再使用的 `canRegenerate/sourceSummary`（按钮不再需要 disabled 逻辑，或保留 disabled 绑定到"种子色非法"——实现者取最简：按钮恒可点，校验兜底）。

`ThemePane.vue`（只动接线）：
- `submitGenerate` 改为：

```ts
async function submitGenerate(source: ThemeSource, name: string): Promise<string | null> {
  const result = addGeneratedTheme(general.value, source, name, builtin)
  if (result.error) return result.error
  const ok = await commit({ general: result.general })
  return ok ? null : '保存失败，请重试'
}
```

- import：`regenerateTheme` → `addGeneratedTheme`；Teleport 上删 `:theme-dirty="general.themeDirty"`；`:submit="submitGenerate"` 不变。

- [ ] **Step 4: 跑测试确认通过**

Run: `npm test -- src/windows/settings/ThemeGenerateDialog.test.ts src/windows/settings/ThemePane.test.ts`
Expected: PASS

- [ ] **Step 5: 全量 + 类型检查 + Commit**

Run: `npm test && npx vue-tsc --noEmit`

```bash
git add src/windows/settings/ThemeGenerateDialog.vue src/windows/settings/ThemeGenerateDialog.test.ts src/windows/settings/ThemePane.vue
git commit -m "feat: 生成主题命名后入库并立即应用"
```

---

### Task 3: 顶部提示条、保存按钮与脏状态 UI 清理

**Files:**
- Modify: `src/windows/settings/ThemePane.vue`
- Modify: `src/windows/settings/ThemePane.test.ts`
- Modify: `src/components/ui/ThemeCard.vue`
- Modify: `src/components/ui/ThemeCard.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `submitGenerate(source, name)`（已接 `addGeneratedTheme`）。
- Produces: `commit(patch: SettingsPatch): Promise<boolean>`（去掉第二个 success 参数）；`ThemeCard` props 变为 `{ themeId, name, active, swatches }`（dirty 删除）。

- [ ] **Step 1: 写失败测试**

`ThemePane.test.ts` 追加：

```ts
it('保存按钮与顶部提示条已移除', async () => {
  const html = await render()
  expect(html).not.toContain('将当前配色保存到主题库')
  expect(html).not.toContain('主题名称')
  expect(html).not.toContain('未保存')
})
```

`ThemeCard.test.ts`：`render` 的 props 参数去掉 `dirty`（`Omit` 掉即可，直接改签名为 `{ active: boolean }`，调用点同步删）；删除 `有未保存修改时渲染红点` 与 `没有修改时不渲染红点` 两个用例，其余调用点的 `dirty: false` 一并删除。

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/windows/settings/ThemePane.test.ts src/components/ui/ThemeCard.test.ts`
Expected: FAIL（保存按钮仍在渲染 / ThemeCard 仍接受 dirty）

- [ ] **Step 3: 实现**

`ThemePane.vue` 模板：
- 删顶部 `<p v-if="notice" class="dp-message error">{{ notice }}</p>`。
- 删 `save-action` 按钮与 `save-row` 表单整块。

`ThemePane.vue` script：
- 删 `notice/saveOpen/saveName/saveError` ref、`startSave/confirmSave` 函数、`REASONS` 中不再使用的键（`REASONS` 本身被 importFile 用，保留）。
- `commit` 签名改 `commit(patch: SettingsPatch): Promise<boolean>`：catch 分支改为 `window.alert(\`保存失败：${...}\`)` 并返回 false；不再设置任何提示。
- `pick`：删"当前修改未保存"确认与 `saveOpen.value = false`；成功后无提示。
- `importFile`：删"当前修改未保存"确认；`notice.value = ...` 全部改为 `window.alert(...)`（导入失败原因、已取消导入不用提示——取消是用户主动行为，改为静默 return）；成功静默（`saveOpen.value = false` 删）。
- `exportTheme`：成功静默（系统保存对话框即确认），失败 `window.alert`。
- `removeTheme`：调用 `deleteTheme(general.value, theme.id, builtin)`（三参）；`saveOpen.value = false` 删；确认弹窗文案保留。
- 删 `isDirty` 函数、`:dirty="isDirty(card.theme)"` 绑定；`findEntry` 若仅 startSave 用过则确认 importFile 是否还用（覆盖确认处仍在用，保留）。
- `General` 类型 import 若不再引用 themeDirty 相关（类型本身保留）不动。

`ThemeCard.vue`：删 `dirty` prop、`<span v-if="dirty" class="dot" />` 与 `.dot` 样式。

- [ ] **Step 4: 跑测试确认通过**

Run: `npm test -- src/windows/settings/ThemePane.test.ts src/components/ui/ThemeCard.test.ts`
Expected: PASS

- [ ] **Step 5: 全量 + 类型检查 + Commit**

Run: `npm test && npx vue-tsc --noEmit`
Expected: PASS / 无错误

```bash
git add src/windows/settings/ThemePane.vue src/windows/settings/ThemePane.test.ts src/components/ui/ThemeCard.vue src/components/ui/ThemeCard.test.ts
git commit -m "refactor: 移除主题页顶部提示条、另存按钮与脏状态 UI"
```
