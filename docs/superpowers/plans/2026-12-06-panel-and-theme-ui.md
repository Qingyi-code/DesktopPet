# 面板设置分组与主题页重排 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 主题页删除圆角节并把"生成主题"收进 M3Dialog 悬浮窗；功能面板整理成背景/卡片设置/布局设置三节并新增独立 token 的卡片圆角；滑块统一实时显示当前值。

**Architecture:** 全部是设置 UI 层改动。卡片圆角沿用 `panel.cardOpacity/cardBlur` 的既有管线（settings 字段 → `PanelWindow.applyPanelSettings` 写根元素 CSS 变量 → `CardFrame` 读变量）；滑块实时值收敛在 `M3Slider` 组件内（input 事件只改显示，change 才落盘）；生成对话框对齐 `LlmModelEditor` 的 M3Dialog + Teleport 模式，草稿底稿归对话框所有。

**Tech Stack:** Vue 3 `<script setup>` + TS、@material/web（md-*）、vitest（SSR `renderToString` 风格）。

**Spec:** `docs/superpowers/specs/2026-12-06-panel-and-theme-ui-design.md`

## Global Constraints

- 测试全部走 `npm test`（vitest run）；组件测试用 `createSSRApp` + `renderToString`，对齐 `ThemePane.test.ts` / `M3Slider.test.ts` 现有风格。
- 新设置字段必须进 `DEFAULT_SETTINGS` 并在 `normalizeSettings`（mergeSettings 内）夹取，命名与既有 panel 字段一致（camelCase）。
- CSS 变量名前缀：面板卡片偏好用 `--dp-card-*`；不得复用 `--dp-shape-radius-*`（三档圆角 token 与主题 shape 字段保留，仅删 UI）。
- 中文 UI 文案；滑块 hint 不再显示范围文本。
- 保留 `theme/library.ts` 的 `updateShape/resetShape`（`library.test.ts` 依赖）。
- 提交信息用 conventional commits（`feat:` / `test:` / `refactor:`）。

## Review Focus

1. 旧设置文件没有 `cardRadius` → mergeSettings 补默认 14，卡片圆角不塌陷。测试：Task 2「cardRadius 缺失补 14」。
2. `cardRadius` 脏值（负数、>24、字符串）→ 钳制 0–24，非法回落 14。测试：Task 2「cardRadius 钳制到 0–24」。
3. 拖动滑块过程中只更新显示、不触发保存（`input` 仅改本地显示值，`change` 才 emit 给落盘逻辑）。测试：Task 1 SSR 渲染含当前值 + 代码审查确认 change 语义未变。
4. 导入带 `shape` 字段的主题后，小控件圆角仍生效（token 与 compile 白名单未动）。回归：Task 4 后跑全量 `npm test`，`compile.test.ts` shape 用例必须仍绿。
5. 生成对话框重复打开不残留上次草稿——对话框 `v-if` 挂载时从当前主题 source 重新初始化。测试：Task 5 用不同 source 渲染断言种子色值。

---

### Task 1: M3Slider 实时值显示

**Files:**
- Modify: `src/components/ui/m3/M3Slider.vue`
- Test: `src/components/ui/m3/M3Slider.test.ts`

**Interfaces:**
- Consumes: 无（底层组件）。
- Produces: `M3Slider` 在滑块右侧渲染当前值 span；新增 emit `input: [value: number]`（拖动中触发，仅更新显示）；`change` 语义不变。后续 Task 3 依赖"hint 显示值已由组件承担"。

- [ ] **Step 1: 写失败测试**（对齐现有 SSR 风格，追加一个用例）

```ts
it('滑块右侧实时显示当前值', async () => {
  const html = await renderToString(
    h(M3Slider, { modelValue: 12.5, min: 0, max: 40, step: 1, ariaLabel: '模糊度' })
  )
  expect(html).toMatch(/class="value"[^>]*>\s*12\.5/)
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/components/ui/m3/M3Slider.test.ts`
Expected: FAIL（找不到 value span）

- [ ] **Step 3: 实现**

`M3Slider.vue`：包一层 flex 容器，`<md-slider>` 右侧加 `<span class="value">{{ shown }}</span>`。新增 `const shown = ref(props.modelValue)`（用 `toRef`+`watch` 同步外部 modelValue 变化）；`md-slider` 上加 `@input="onInput"`，`onInput` 用现成的 `readNumberValue` 读值，更新 `shown` 并 emit `update:modelValue`（不 emit `change`，落盘时机不变）。注意 TS：setup 里 props 需先 `const props = defineProps<...>()` 才能被 watch 引用。样式：容器 `display:flex; align-items:center; gap: var(--dp-space-2, 8px);`，`.value { min-width: 2.5em; text-align: right; font-variant-numeric: tabular-nums; opacity: .7; }`。

- [ ] **Step 4: 跑测试确认通过**

Run: `npm test -- src/components/ui/m3/M3Slider.test.ts`
Expected: PASS（原有用例也绿）

- [ ] **Step 5: 迁移三处滑块 hint**

- `src/windows/settings/PanelPane.vue:48` 删 `<template #hint>0 – 40 px</template>`；`:59` 删 `<template #hint>0.3 – 1</template>`。
- `src/windows/settings/ThemePane.vue:74` 删 `<template #hint>{{ draft.contrast }}</template>`。

- [ ] **Step 6: 全量测试 + 提交**

Run: `npm test`
Expected: PASS

```bash
git add src/components/ui/m3/M3Slider.vue src/components/ui/m3/M3Slider.test.ts src/windows/settings/PanelPane.vue src/windows/settings/ThemePane.vue
git commit -m "feat: 滑块统一实时显示当前值"
```

---

### Task 2: panel.cardRadius 设置字段与 CSS 变量

**Files:**
- Modify: `src/services/settings.ts`（panel 接口 ~:32-43、DEFAULT_SETTINGS ~:87-94、normalize ~:158-162）
- Modify: `src/windows/PanelWindow.vue`（`applyPanelSettings` ~:277-283）
- Modify: `src/components/CardFrame.vue:20`
- Test: `src/services/settings.test.ts`

**Interfaces:**
- Produces: `Settings['panel']['cardRadius']: number`（0–24，默认 14）；根元素变量 `--dp-card-radius`（`Npx` 字符串）；`CardFrame` 读 `var(--dp-card-radius, 14px)`。Task 3 的滑杆与 Task 2 的字段对接。

- [ ] **Step 1: 写失败测试**

在 `settings.test.ts` 的 panel describe 内追加：

```ts
it('cardRadius 缺失补 14', () => {
  expect(mergeSettings({}).panel.cardRadius).toBe(14)
})

it('cardRadius 钳制到 0–24', () => {
  expect(mergeSettings({ panel: { cardRadius: -5 } }).panel.cardRadius).toBe(0)
  expect(mergeSettings({ panel: { cardRadius: 80 } }).panel.cardRadius).toBe(24)
  expect(mergeSettings({ panel: { cardRadius: 'x' } }).panel.cardRadius).toBe(14)
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/services/settings.test.ts`
Expected: FAIL（cardRadius undefined）

- [ ] **Step 3: 实现**

`settings.ts`：panel 接口加 `/** 卡片圆角，0–24 px；合并时夹取 */ cardRadius: number`；`DEFAULT_SETTINGS.panel` 加 `cardRadius: 14`；normalize 里对齐 `cardBlur` 写法：`panel.cardRadius = clampNumber(panel.cardRadius, 0, 24, DEFAULT_SETTINGS.panel.cardRadius)`。
`PanelWindow.vue` `applyPanelSettings`：仿 cardBlur 加 `root.style.setProperty('--dp-card-radius', \`${Math.round(clamp)}px\`)`，clamp 0–24、非有限数回落 14（对齐 cardOpacity 的写法）。
`CardFrame.vue:20`：`border-radius: var(--dp-card-radius, 14px);`

- [ ] **Step 4: 跑测试确认通过**

Run: `npm test -- src/services/settings.test.ts`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/services/settings.ts src/services/settings.test.ts src/windows/PanelWindow.vue src/components/CardFrame.vue
git commit -m "feat: 卡片圆角独立 token --dp-card-radius"
```

---

### Task 3: PanelPane 三节重组 + 卡片圆角滑杆

**Files:**
- Modify: `src/windows/settings/PanelPane.vue`
- Test: `src/windows/settings/PanelPane.test.ts`（新建）

**Interfaces:**
- Consumes: Task 1 的 M3Slider 实时值；Task 2 的 `settings.panel.cardRadius` 与 `--dp-card-radius` 管线。
- Produces: 设置页功能面板分「背景」「卡片设置」「布局设置」三节。

- [ ] **Step 1: 写失败测试**（对齐 ThemePane.test.ts 的 SSR 风格）

新建 `PanelPane.test.ts`：

```ts
import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import PanelPane from './PanelPane.vue'
import { DEFAULT_SETTINGS } from '../../services/settings'

function render(): Promise<string> {
  const app = createSSRApp({
    render: () => h(PanelPane, { settings: DEFAULT_SETTINGS, apply: async () => {} }),
  })
  return renderToString(app)
}

it('分为背景/卡片设置/布局设置三节', async () => {
  const html = await render()
  expect(html).toContain('背景')
  expect(html).toContain('卡片设置')
  expect(html).toContain('布局设置')
  expect(html).not.toContain('外观')
})

it('卡片设置含卡片圆角滑杆', async () => {
  const html = await render()
  expect(html).toContain('卡片圆角')
  expect(html).toContain('max="24"')
  expect(html).toContain('value="14"')
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/windows/settings/PanelPane.test.ts`
Expected: FAIL（无「卡片设置」「卡片圆角」）

- [ ] **Step 3: 重组模板**

`PanelPane.vue` template 改为三节（行内容整体搬移，逻辑不动）：
- `DpSection title="背景"`：背景单选、壁纸预览、选择图片按钮（现 5-38 行内容）。
- `DpSection title="卡片设置"`：卡片背景透明度、模糊度、新增卡片圆角、卡片标题。
- `DpSection title="布局设置"`：列数、重置布局及提示（现 79-82 行）。

卡片圆角行（透明度行之后）：

```html
<DpRow label="卡片圆角">
  <M3Slider
    :model-value="settings.panel.cardRadius"
    :min="0"
    :max="24"
    :step="1"
    ariaLabel="卡片圆角"
    @change="onRadius"
  />
</DpRow>
```

script 加（对齐 `onBlur`）：

```ts
async function onRadius(value: number): Promise<void> {
  const clamped = Math.min(24, Math.max(0, Math.round(value)))
  try {
    await props.apply({ panel: { cardRadius: clamped } })
  } catch (err) {
    errorMsg.value = `保存失败：${err instanceof Error ? err.message : String(err)}`
  }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npm test -- src/windows/settings/PanelPane.test.ts`
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/PanelPane.vue src/windows/settings/PanelPane.test.ts
git commit -m "feat: 功能面板设置分为背景/卡片/布局三节并新增卡片圆角"
```

---

### Task 4: ThemePane 删除圆角节

**Files:**
- Modify: `src/windows/settings/ThemePane.vue`
- Test: `src/windows/settings/ThemePane.test.ts`

**Interfaces:**
- Consumes: 无。
- Produces: ThemePane 不再有圆角 UI；`theme/library.ts` 的 `updateShape/resetShape` 保留不动。

- [ ] **Step 1: 写失败测试**

`ThemePane.test.ts` 的第二个用例后追加：

```ts
it('圆角编辑入口已移除', async () => {
  const html = await render()
  expect(html).not.toContain('圆角')
  expect(html).not.toContain('恢复默认')
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/windows/settings/ThemePane.test.ts`
Expected: FAIL（仍有「圆角」节）

- [ ] **Step 3: 删除**

模板删 `DpSection title="圆角"` 整块（现 102-119 行）。script 删：`labelOf/shapeOf/commitShape/resetOne` 函数、`LABELS` 常量、`LENGTH` 正则、`SHAPE_TOKENS/updateShape/resetShape` 导入。`invalid` reactive、`HEX` 保留（种子色校验仍用）。
**不改** `theme/library.ts`。

- [ ] **Step 4: 全量测试确认通过**

Run: `npm test`
Expected: PASS（含 `library.test.ts` 的 shape 用例）

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/ThemePane.vue src/windows/settings/ThemePane.test.ts
git commit -m "refactor: 主题页移除圆角编辑节"
```

---

### Task 5: 生成主题收进悬浮窗

**Files:**
- Create: `src/windows/settings/ThemeGenerateDialog.vue`
- Modify: `src/windows/settings/ThemePane.vue`
- Test: `src/windows/settings/ThemeGenerateDialog.test.ts`（新建）、`src/windows/settings/ThemePane.test.ts`

**Interfaces:**
- Consumes: `theme/library.ts` 的 `regenerateTheme`；`M3Dialog`（props `open: boolean`，emits `cancel`，slots `headline/actions`，见 `LlmModelEditor.vue` 用法）。
- Produces:
  - `ThemeGenerateDialog` props：`source: ThemeSource`（当前主题 source）、`themeDirty: boolean`、`submit: (source: ThemeSource) => Promise<boolean>`、`close: () => void`。内部自持 `draft`（挂载时从 `source` 初始化）、种子色校验、对比度滑杆。重新生成成功后 `close()`。
  - ThemePane 提供 `submitGenerate(source: ThemeSource): Promise<boolean>`（校验在对话框内做，这里只 commit）。

- [ ] **Step 1: 写失败测试**

新建 `ThemeGenerateDialog.test.ts`：

```ts
import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ThemeGenerateDialog from './ThemeGenerateDialog.vue'
import type { ThemeSource } from '../../theme/types'

const source: ThemeSource = { seed: '#0B57D0', variant: 'tonalSpot', contrast: 0 }

function render(src: ThemeSource): Promise<string> {
  const app = createSSRApp({
    render: () =>
      h(ThemeGenerateDialog, {
        source: src,
        themeDirty: false,
        submit: async () => true,
        close: () => {},
      }),
  })
  return renderToString(app)
}

it('从当前主题 source 初始化底稿', async () => {
  const html = await render(source)
  expect(html).toContain('种子色')
  expect(html).toContain('重新生成')
  expect(html).toContain('value="#0B57D0"')
})

it('换主题重开不残留上次草稿', async () => {
  const html = await render({ seed: '#2E6B45', variant: 'vibrant', contrast: 1 })
  expect(html).toContain('value="#2E6B45"')
  expect(html).not.toContain('#0B57D0')
})
```

`ThemePane.test.ts` 修改第一个用例（生成内容移入对话框后主页面不再渲染）：

```ts
it('只保留明暗与生成入口，生成表单在悬浮窗内', async () => {
  const html = await render()
  expect(html).toContain('跟随系统')
  expect(html).toContain('＋ 生成主题')
  expect(html).not.toContain('种子色')
  expect(html).not.toContain('重新生成')
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test -- src/windows/settings/ThemeGenerateDialog.test.ts src/windows/settings/ThemePane.test.ts`
Expected: FAIL（组件不存在 / ThemePane 仍渲染生成表单）

- [ ] **Step 3: 新建 `ThemeGenerateDialog.vue`**

结构对齐 `LlmModelEditor.vue`：`<M3Dialog :open="true" @cancel="close">`，headline「生成主题」。搬运 ThemePane 现生成节的全部行（种子色 color input + hex 文本框、风格 M3Select、对比度 M3Slider——Task 1 后已无 hint、成功色、`generate-row` 的重新生成按钮 + sourceSummary），样式搬运 `.generate-row/.color-input/.hex-input` 及相关 scoped CSS。
script：props 按上面的 Interfaces；`const draft = reactive<ThemeSource>({ ...props.source })`（组件 `v-if` 挂载，无需 watch 外部 source）；`invalid` reactive 只剩 `seed/successSeed`；`onSeedColor/onSeedText/onSuccessColor/onSuccessText/setContrast/hexOf/isHex` 从 ThemePane 原样搬入；`sourceSummary` 改由 `props.source` 计算；`canRegenerate` 逻辑不变（与 `props.source` 比较）；`regenerate` 校验 hex 后 `const ok = await props.submit({ ...draft, seed: draft.seed.trim() })`，`ok` 为真时 `Object.assign(draft, ...)` 并 `props.close()`。注意 `regenerate` 里"当前主题有未保存修改"的 `window.confirm` 仍在此处（UX 归对话框）。

- [ ] **Step 4: ThemePane 接线**

模板：删整个 `DpSection title="生成"`（现 38-100 行）；主题库 `DpSection` 的 body 第一个子元素（卡片墙 `.wall` 之前）加入口：

```html
<md-outlined-button type="button" class="generate-entry" data-testid="theme-generate" @click="generateOpen = true">
  ＋ 生成主题
</md-outlined-button>
```

样式对齐 LlmPane `.model-add`（自适应宽度即可，放在 `.wall` 上方）。文件末尾加：

```html
<Teleport to=".settings-root">
  <ThemeGenerateDialog
    v-if="generateOpen"
    :source="current.value.source"
    :theme-dirty="general.value.themeDirty"
    :submit="submitGenerate"
    :close="() => (generateOpen = false)"
  />
</Teleport>
```

（`<script setup>` 模板内直接写 `current.source` / `general.themeDirty`，不要 `.value`。）

script：加 `const generateOpen = ref(false)`；`submitGenerate` 实现：

```ts
async function submitGenerate(source: ThemeSource): Promise<boolean> {
  return commit({ general: regenerateTheme(general.value, source, builtin) }, '已按新种子重新生成')
}
```

删：`draft` reactive 及其 `watch`、`canRegenerate`、`setContrast/onSeedColor/onSeedText/onSuccessColor/onSuccessText/hexOf/isHex`；删导入 `M3Select/M3Slider/M3TextField`、`DEFAULT_SUCCESS_SEED`、`ContrastLevel/ThemeVariant`（`ThemeSource` 保留给 `submitGenerate` 签名）。`regenerateTheme` 导入保留。

- [ ] **Step 5: 跑测试确认通过**

Run: `npm test`
Expected: PASS（含更新后的 ThemePane.test.ts 与新对话框用例）

- [ ] **Step 6: 提交**

```bash
git add src/windows/settings/ThemeGenerateDialog.vue src/windows/settings/ThemeGenerateDialog.test.ts src/windows/settings/ThemePane.vue src/windows/settings/ThemePane.test.ts
git commit -m "feat: 生成主题改为窗口内悬浮窗，主题页只留主题库与主题设置"
```
