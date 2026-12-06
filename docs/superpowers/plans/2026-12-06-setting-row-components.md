# Setting Row Components Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `src/windows/settings/layout/` 交付 7 个单控件设置行组件（其中选项组只用 chip、支持单选/多选），并把设置页现有的 3 处 radio 组和 1 处手写 chip 组迁移过去，界面不再出现 radio。

**Architecture:** 每个组件 = `SettingRow` 外壳 + 一个现有 M3 包装控件；组件只做 props 归一化与语义事件映射，不写设置、不钳制、不弹提示。迁移任务只替换选项组控件，保留各 pane 的写入函数与业务状态。

**Tech Stack:** Vue 3 `<script setup lang="ts">`、Vitest 5.1.2（`renderToString` SSR 测试 + jsdom 交互测试）、`@material/web` 经 `src/components/ui/m3/` 包装、pnpm 12.10.1。

**Spec:** `docs/superpowers/specs/2026-12-06-setting-row-components-design.md`

## Global Constraints

- 组件放 `src/windows/settings/layout/`，测试放 `tests/windows/settings/layout/`；`src` 下禁止新增 `.test.ts`。
- 公共 props 一律为 `label: string`、`comment?: string`、`disabled?: boolean`、`size?: 'xs'|'sm'|'md'|'lg'`；`SettingSliderRow` 例外：`modelValue: number` 必填、无 `defaultValue`。
- `defaultValue` 只在 `modelValue == null` 时兜底；`''` 是用户清空后的有效值，不触发兜底。
- 组件只 emit `update:modelValue` / `change`（`SettingActionRow` 为 `click`）；不得调用 `saveSettings()`、`invoke()` 或 `emit('dp://settings-changed')`。
- 不写 `gap: Npx` / `font-size: Npx`，不用 `--dp-font-*`；间距必须写 `gap: var(--dp-space-N, <档值>);`，字号只用 `--md-sys-typescale-*` 变量。
- 不修改 `SettingRow.vue` / `SettingSection.vue` / `controls.css` / `SettingsPage.vue`，不改其中未提交的调试样式；不删除 `M3Radio.vue` 或其测试。
- 不覆盖 `LlmModelEditor.vue` 等文件中用户未提交的 WIP：只替换选项组模板与 import，保留 `setType()`、字段重置、注释等逻辑。
- 迁移后设置界面不得出现 `md-radio`；选项组一律 `md-filter-chip`。
- 当前基线：`npm test` = 83 files / 500 tests；`npx vue-tsc --noEmit` = 0。

## Review Focus

- 单选 chip 重复点击已选中项：不得重复发事件 — 测试见 Task 6 的 `单选点已选项不发事件，点新项发新值`。
- 多选 chip 点击增删：必须发新数组引用且不修改入参 — 测试见 Task 6 的 `多选点击增删并发新数组`。
- `SettingNumberRow` 收到 `abc` / `1e` / `-` / 空串：一律发 `null`，不得把非法值交给 pane — 测试见 Task 4 的 `parseNumberSetting`。
- `disabled` 必须落到内部 M3 控件，而不是只挂在根元素上 — 测试见 Task 1 的 `disabled 透传给开关，默认值仅作 null 兜底`。
- 迁移不得改变写入逻辑和 WIP：`LlmModelEditor` 的 `setType()` 仍重置该类型专用字段，`PanelPane` 的图片预览/按钮仍条件渲染 — 测试见 Task 10 的 `类型 chip 仍走 setType 且保留字段重置` 与 Task 9 的 `背景模式改为 chip 且保留图片预览条件渲染`。

---

### Task 1: `SettingSwitchRow`

**Files:**
- Create: `src/windows/settings/layout/SettingSwitchRow.vue`
- Test: `tests/windows/settings/layout/SettingSwitchRow.test.ts`

**Interfaces:**
- Consumes: `SettingRow`（`label`/`comment`/`size`，默认插槽）、`M3Switch`（`modelValue: boolean`、`ariaLabel: string`、`disabled?`）
- Produces: `SettingSwitchRow` — props `label`、`comment?`、`disabled?`、`size?`、`modelValue?: boolean | null`、`defaultValue?: boolean`、`ariaLabel?`；emits `update:modelValue: boolean`、`change: boolean`

- [ ] **Step 1: 写失败测试**

`tests/windows/settings/layout/SettingSwitchRow.test.ts`:

```ts
import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingSwitchRow from '../../../../src/windows/settings/layout/SettingSwitchRow.vue'

it('渲染 label/comment 并把 label 作为 ariaLabel', async () => {
  const html = await renderToString(
    h(SettingSwitchRow, { label: '置顶', comment: '始终显示' })
  )
  expect(html).toContain('dp-row-label')
  expect(html).toContain('置顶')
  expect(html).toContain('dp-row-comment')
  expect(html).toContain('aria-label="置顶"')
})

it('disabled 透传给开关，默认值仅作 null 兜底', async () => {
  const html = await renderToString(
    h(SettingSwitchRow, {
      label: '置顶',
      modelValue: null,
      defaultValue: true,
      disabled: true,
    })
  )
  expect(html).toContain('<md-switch')
  expect(html).toContain('selected="true"')
  expect(html).toContain('disabled="true"')
})
```

- [ ] **Step 2: 确认失败**

Run: `npx vitest run tests/windows/settings/layout/SettingSwitchRow.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现组件**

在 `src/windows/settings/layout/SettingSwitchRow.vue` 定义上述 props/emits；根为 `SettingRow`，透传 `label`/`comment`/`size`，默认插槽里放 `M3Switch`。`modelValue == null` 时用 `defaultValue ?? false` 作为 `M3Switch.modelValue`；`ariaLabel` 默认取 `label`。把 `M3Switch` 的 `update:modelValue`、`change` 原样转发。组件样式用 scoped 且不含 `gap`/`font-size` 声明。

- [ ] **Step 4: 验证**

Run: `npx vitest run tests/windows/settings/layout/SettingSwitchRow.test.ts && npm test && npx vue-tsc --noEmit`
Expected: 新测试 2 passed；全量测试全绿；tsc exit 0

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/layout/SettingSwitchRow.vue tests/windows/settings/layout/SettingSwitchRow.test.ts
git commit -m "feat(settings): add SettingSwitchRow"
```

---

### Task 2: `SettingSelectRow`

**Files:**
- Create: `src/windows/settings/layout/SettingSelectRow.vue`
- Test: `tests/windows/settings/layout/SettingSelectRow.test.ts`

**Interfaces:**
- Consumes: Task 1 的公共 props 约定；`M3Select`（`modelValue: string`、`options`、`ariaLabel`、`disabled?`、`size?: 'sm'|'md'|'lg'`）
- Produces: `SettingSelectRow` — 额外 props `options: ReadonlyArray<{ value: string; label: string }>`、`defaultValue?: string`、`ariaLabel?`；`size` 同时映射给 `M3Select`（`xs→sm`，其余同名）；emits `update:modelValue: string`、`change: string`

- [ ] **Step 1: 写失败测试**

`tests/windows/settings/layout/SettingSelectRow.test.ts`:

```ts
import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingSelectRow from '../../../../src/windows/settings/layout/SettingSelectRow.vue'

const options = [
  { value: 'remember', label: '记住位置' },
  { value: 'default', label: '每次回默认位置' },
]

it('渲染下拉选项与 aria-label', async () => {
  const html = await renderToString(
    h(SettingSelectRow, { label: '位置', options, modelValue: 'remember', ariaLabel: '宠物位置' })
  )
  expect(html).toContain('<md-outlined-select')
  expect(html).toContain('记住位置')
  expect(html).toContain('aria-label="宠物位置"')
})

it('size 同时作用于行高与下拉密度，null 走默认值', async () => {
  const html = await renderToString(
    h(SettingSelectRow, { label: '位置', options, modelValue: null, defaultValue: 'default', size: 'xs' })
  )
  expect(html).toContain('dp-row--xs')
  expect(html).toContain('m3-select--sm')
  expect(html).toContain('value="default"')
})
```

- [ ] **Step 2: 确认失败**

Run: `npx vitest run tests/windows/settings/layout/SettingSelectRow.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现组件**

`SettingSelectRow.vue` 用 `SettingRow` + `M3Select`，`modelValue == null` 时用 `defaultValue ?? ''`；`ariaLabel` 默认取 `label`；`size` 映射 `xs→sm`，其余同名传给 `M3Select`。转发 `M3Select` 的两个事件。

- [ ] **Step 4: 验证**

Run: `npx vitest run tests/windows/settings/layout/SettingSelectRow.test.ts && npm test && npx vue-tsc --noEmit`
Expected: 新测试 2 passed；全量全绿；tsc exit 0

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/layout/SettingSelectRow.vue tests/windows/settings/layout/SettingSelectRow.test.ts
git commit -m "feat(settings): add SettingSelectRow"
```

---

### Task 3: `SettingTextFieldRow`

**Files:**
- Create: `src/windows/settings/layout/SettingTextFieldRow.vue`
- Test: `tests/windows/settings/layout/SettingTextFieldRow.test.ts`

**Interfaces:**
- Consumes: Task 1 的公共 props 约定；`M3TextField`（`modelValue: string | number`、`type?`、`placeholder?`、`ariaLabel`、`disabled?`；`update:modelValue` 来自 input，`change` 来自 change）
- Produces: `SettingTextFieldRow` — 额外 props `type?: 'text'|'password'|'number'|'search'`、`placeholder?`、`defaultValue?: string`、`ariaLabel?`；emits `update:modelValue: string`、`change: string`

- [ ] **Step 1: 写失败测试**

`tests/windows/settings/layout/SettingTextFieldRow.test.ts`:

```ts
import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingTextFieldRow from '../../../../src/windows/settings/layout/SettingTextFieldRow.vue'

it('渲染文本框并透传 type/placeholder/disabled', async () => {
  const html = await renderToString(
    h(SettingTextFieldRow, {
      label: 'API Key',
      comment: '存在本机',
      type: 'password',
      placeholder: '未设置',
      modelValue: 'secret',
      disabled: true,
    })
  )
  expect(html).toContain('<md-outlined-text-field')
  expect(html).toContain('type="password"')
  expect(html).toContain('placeholder="未设置"')
  expect(html).toContain('aria-label="API Key"')
  expect(html).toContain('disabled="true"')
})

it('null 走默认值，空串保持空串', async () => {
  const fallback = await renderToString(
    h(SettingTextFieldRow, { label: '名称', modelValue: null, defaultValue: 'pet' })
  )
  const empty = await renderToString(
    h(SettingTextFieldRow, { label: '名称', modelValue: '' })
  )
  expect(fallback).toContain('value="pet"')
  expect(empty).toContain('value=""')
})
```

- [ ] **Step 2: 确认失败**

Run: `npx vitest run tests/windows/settings/layout/SettingTextFieldRow.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现组件**

`SettingTextFieldRow.vue` 用 `SettingRow` + `M3TextField`；`modelValue == null` 时用 `defaultValue ?? ''`。`update:modelValue`/`change` 转发字符串值，不做转换。

- [ ] **Step 4: 验证**

Run: `npx vitest run tests/windows/settings/layout/SettingTextFieldRow.test.ts && npm test && npx vue-tsc --noEmit`
Expected: 新测试 2 passed；全量全绿；tsc exit 0

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/layout/SettingTextFieldRow.vue tests/windows/settings/layout/SettingTextFieldRow.test.ts
git commit -m "feat(settings): add SettingTextFieldRow"
```

---

### Task 4: `SettingNumberRow`

**Files:**
- Create: `src/windows/settings/layout/number-value.ts`
- Create: `src/windows/settings/layout/SettingNumberRow.vue`
- Test: `tests/windows/settings/layout/SettingNumberRow.test.ts`

**Interfaces:**
- Consumes: Task 3 的 `SettingTextFieldRow` 约定；`parseNumberSetting(raw: string): number | null`
- Produces: `SettingNumberRow` — 额外 props `min?/max?/step?: number`、`placeholder?`、`defaultValue?: number`；emits `update:modelValue: number | null`、`change: number | null`

- [ ] **Step 1: 写失败测试**

`tests/windows/settings/layout/SettingNumberRow.test.ts`:

```ts
import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parseNumberSetting } from '../../../../src/windows/settings/layout/number-value'
import SettingNumberRow from '../../../../src/windows/settings/layout/SettingNumberRow.vue'

it('parseNumberSetting 把空串和非有限数字归一为 null', () => {
  expect(parseNumberSetting('')).toBeNull()
  expect(parseNumberSetting('abc')).toBeNull()
  expect(parseNumberSetting('1e')).toBeNull()
  expect(parseNumberSetting('-')).toBeNull()
  expect(parseNumberSetting('0.5')).toBe(0.5)
})

it('渲染数字输入并透传 min/max/step', async () => {
  const html = await renderToString(
    h(SettingNumberRow, {
      label: '缩放',
      modelValue: 1,
      min: 0.5,
      max: 2,
      step: 0.1,
    })
  )
  expect(html).toContain('<md-outlined-text-field')
  expect(html).toContain('type="number"')
  expect(html).toContain('min="0.5"')
  expect(html).toContain('max="2"')
  expect(html).toContain('step="0.1"')
})
```

- [ ] **Step 2: 确认失败**

Run: `npx vitest run tests/windows/settings/layout/SettingNumberRow.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现**

`number-value.ts` 导出 `parseNumberSetting(raw: string): number | null`：`raw.trim() === ''` 或 `Number(raw)` 非有限时返回 `null`，否则返回该数字。`SettingNumberRow.vue` 用 `SettingRow` + `M3TextField type="number"`，显示值用 `modelValue == null ? (defaultValue ?? '') : String(modelValue)`；收到 `M3TextField` 的字符串后经 `parseNumberSetting` 转成 `number | null` 再 emit 两个事件；不做钳制。

- [ ] **Step 4: 验证**

Run: `npx vitest run tests/windows/settings/layout/SettingNumberRow.test.ts && npm test && npx vue-tsc --noEmit`
Expected: 新测试 2 passed；全量全绿；tsc exit 0

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/layout/number-value.ts src/windows/settings/layout/SettingNumberRow.vue tests/windows/settings/layout/SettingNumberRow.test.ts
git commit -m "feat(settings): add SettingNumberRow"
```

---

### Task 5: `SettingSliderRow`

**Files:**
- Create: `src/windows/settings/layout/SettingSliderRow.vue`
- Test: `tests/windows/settings/layout/SettingSliderRow.test.ts`

**Interfaces:**
- Consumes: Task 1 的公共 props 约定；`M3Slider`（`modelValue: number`、`min/max/step: number`、`ariaLabel`、`disabled?`）
- Produces: `SettingSliderRow` — `modelValue: number` 必填、`min/max/step: number` 必填、无 `defaultValue`；emits `update:modelValue: number`、`change: number`

- [ ] **Step 1: 写失败测试**

`tests/windows/settings/layout/SettingSliderRow.test.ts`:

```ts
import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingSliderRow from '../../../../src/windows/settings/layout/SettingSliderRow.vue'

it('透传滑块范围与 aria-label，不暴露 defaultValue', async () => {
  const html = await renderToString(
    h(SettingSliderRow, {
      label: '模糊度',
      modelValue: 12,
      min: 0,
      max: 40,
      step: 1,
      disabled: true,
    })
  )
  expect(html).toContain('<md-slider')
  expect(html).toContain('min="0"')
  expect(html).toContain('max="40"')
  expect(html).toContain('step="1"')
  expect(html).toContain('aria-label="模糊度"')
  expect(html).toContain('disabled="true"')
  expect(SettingSliderRow.props).not.toHaveProperty('defaultValue')
})
```

- [ ] **Step 2: 确认失败**

Run: `npx vitest run tests/windows/settings/layout/SettingSliderRow.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现组件**

`SettingSliderRow.vue` 用 `SettingRow` + `M3Slider`，`modelValue` 与 `min/max/step/disabled` 直接透传，`ariaLabel` 默认取 `label`，两个事件原样转发。不声明 `defaultValue` prop。

- [ ] **Step 4: 验证**

Run: `npx vitest run tests/windows/settings/layout/SettingSliderRow.test.ts && npm test && npx vue-tsc --noEmit`
Expected: 新测试 1 passed；全量全绿；tsc exit 0

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/layout/SettingSliderRow.vue tests/windows/settings/layout/SettingSliderRow.test.ts
git commit -m "feat(settings): add SettingSliderRow"
```

---

### Task 6: `SettingChipRow`（单选 + 多选）

**Files:**
- Create: `src/windows/settings/layout/SettingChipRow.vue`
- Test: `tests/windows/settings/layout/SettingChipRow.test.ts`

**Interfaces:**
- Consumes: Task 1 的公共 props 约定；`M3FilterChip`（`modelValue: boolean`、`disabled?`，只 emit `update:modelValue: boolean`）
- Produces: `SettingChipRow` — 额外 props `multiple?: boolean`（默认 false）、`options: ReadonlyArray<{ value: string; label: string }>`、`defaultValue?: string | string[]`、`ariaLabel?`；单选 `modelValue: string | null`，多选 `modelValue: string[]`；emits `update:modelValue: string | string[]`、`change: string | string[]`

- [ ] **Step 1: 写失败测试**

`tests/windows/settings/layout/SettingChipRow.test.ts`:

```ts
// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingChipRow from '../../../../src/windows/settings/layout/SettingChipRow.vue'

const options = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
]

function mount(props: Record<string, unknown>, seen: unknown[]): HTMLElement {
  const host = document.createElement('div')
  document.body.appendChild(host)
  createApp({
    render: () => h(SettingChipRow, {
      ...props,
      'onUpdate:modelValue': (value: unknown) => seen.push(value),
    }),
  }).mount(host)
  return host
}

it('SSR 渲染 chip 组与每项 aria-label', async () => {
  const html = await renderToString(
    h(SettingChipRow, { label: '明暗', options, modelValue: 'light', disabled: true })
  )
  expect(html.match(/<md-filter-chip/g)).toHaveLength(2)
  expect(html).toContain('跟随系统')
  expect(html).toContain('aria-label="明暗：跟随系统"')
  expect(html).toContain('disabled="true"')
})

it('单选点已选项不发事件，点新项发新值', async () => {
  const seen: unknown[] = []
  const host = mount({ label: '明暗', options, modelValue: 'light' }, seen)
  const chips = host.querySelectorAll('md-filter-chip')
  chips[1].dispatchEvent(new Event('click', { bubbles: true }))
  await nextTick()
  expect(seen).toEqual([])
  chips[0].dispatchEvent(new Event('click', { bubbles: true }))
  await nextTick()
  expect(seen).toEqual(['system'])
})

it('多选点击增删并发新数组', async () => {
  const original = ['light']
  const seen: unknown[] = []
  const host = mount({ label: '风格', options, multiple: true, modelValue: original }, seen)
  const chips = host.querySelectorAll('md-filter-chip')
  chips[0].dispatchEvent(new Event('click', { bubbles: true }))
  await nextTick()
  expect(seen).toEqual([['light', 'system']])
  expect(original).toEqual(['light'])
})
```

- [ ] **Step 2: 确认失败**

Run: `npx vitest run tests/windows/settings/layout/SettingChipRow.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现组件**

`SettingChipRow.vue` 用 `SettingRow` + `dp-choices` + `M3FilterChip` × n；每项 `:model-value` 由 `modelValue` 计算：单选为 `value === modelValue`，多选为数组包含 `value`（`null` 时用 `defaultValue ?? ''` 或 `[]`）。每项 aria-label 为 `${ariaLabel ?? label}：${option.label}`，通过 attr fallthrough 落到 `md-filter-chip`。收到 `M3FilterChip` 的 `update:modelValue`（布尔）：单选只在 `true` 时 emit 该项 `value`，`false` 时忽略；多选在 `true` 时追加、`false` 时移除，emit 新数组（不改入参）。同时 emit `change`，值与 `update:modelValue` 相同。

- [ ] **Step 4: 验证**

Run: `npx vitest run tests/windows/settings/layout/SettingChipRow.test.ts && npm test && npx vue-tsc --noEmit`
Expected: 新测试 3 passed；全量全绿；tsc exit 0

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/layout/SettingChipRow.vue tests/windows/settings/layout/SettingChipRow.test.ts
git commit -m "feat(settings): add SettingChipRow"
```

---

### Task 7: `SettingActionRow`

**Files:**
- Create: `src/windows/settings/layout/SettingActionRow.vue`
- Test: `tests/windows/settings/layout/SettingActionRow.test.ts`

**Interfaces:**
- Consumes: Task 1 的公共 props 约定；`md-text-button` / `md-outlined-button` / `md-filled-button`（Vite 已注册为 custom element）
- Produces: `SettingActionRow` — 额外 props `actionLabel: string`、`tone?: 'text'|'outlined'|'filled'`（默认 text）、`#action` 可选插槽；emits `click: []`。提供插槽时组件不发 `click`，`actionLabel`/`tone`/`disabled` 由插槽内容自行负责。

- [ ] **Step 1: 写失败测试**

`tests/windows/settings/layout/SettingActionRow.test.ts`:

```ts
import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingActionRow from '../../../../src/windows/settings/layout/SettingActionRow.vue'

it('按 tone 渲染内置按钮并透传 disabled', async () => {
  const html = await renderToString(
    h(SettingActionRow, { label: '重置', comment: '清空布局', tone: 'outlined', actionLabel: '重置布局', disabled: true })
  )
  expect(html).toContain('dp-row-comment')
  expect(html).toContain('<md-outlined-button')
  expect(html).toContain('disabled="true"')
  expect(html).toContain('重置布局')
  expect(SettingActionRow.emits).toContain('click')
})

it('#action 插槽替换内置按钮且不包额外 DOM', async () => {
  const html = await renderToString(
    h(SettingActionRow, { label: '测试', actionLabel: '忽略' }, {
      action: () => h('md-filled-button', '测试连接'),
    })
  )
  expect(html).toContain('<md-filled-button')
  expect(html).toContain('测试连接')
  expect(html).not.toContain('忽略')
})
```

- [ ] **Step 2: 确认失败**

Run: `npx vitest run tests/windows/settings/layout/SettingActionRow.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现组件**

`SettingActionRow.vue` 用 `SettingRow` 外壳；无 `#action` 时按 `tone` 渲染 `<md-*button :disabled="disabled" @click="emit('click')">{{ actionLabel }}</md-*button>`；有 `#action` 时只渲染 `<slot name="action" />`，不包额外元素、不监听 click。

- [ ] **Step 4: 验证**

Run: `npx vitest run tests/windows/settings/layout/SettingActionRow.test.ts && npm test && npx vue-tsc --noEmit`
Expected: 新测试 2 passed；全量全绿；tsc exit 0

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/layout/SettingActionRow.vue tests/windows/settings/layout/SettingActionRow.test.ts
git commit -m "feat(settings): add SettingActionRow"
```

---

### Task 8: 迁移 `GeneralPane` 的关闭行为到 chip

**Files:**
- Modify: `src/windows/settings/GeneralPane.vue:4-19,31-33`
- Modify: `tests/windows/settings/GeneralPane.test.ts`

**Interfaces:**
- Consumes: Task 6 的 `SettingChipRow`（单选；`options` 用 `{ value, label }`；`update:modelValue` 发 `string`）
- Produces: 设置页关闭行为设置项从 `md-radio` 改为 `md-filter-chip`，`update({ general: { closePanel: ... } })` 调用保持不变

- [ ] **Step 1: 写失败测试**

把 `tests/windows/settings/GeneralPane.test.ts` 中的断言改为：

```ts
  expect(html.match(/<md-filter-chip/g)).toHaveLength(2)
  expect(html).not.toContain('<md-radio')
```

其它断言保持原样。

- [ ] **Step 2: 确认失败**

Run: `npx vitest run tests/windows/settings/GeneralPane.test.ts`
Expected: FAIL（仍渲染 `md-radio`）

- [ ] **Step 3: 迁移模板**

`GeneralPane.vue`：把 `关闭面板时` 那一行改为 `<SettingChipRow label="关闭面板时" :options="CLOSE_BEHAVIORS.map(...)" :model-value="settings.general.closePanel" @update:model-value="onClosePanel" />`；`CLOSE_BEHAVIORS` 由 `{ id, label }` 转成 `{ value, label }`（或新增一个计算属性，不改常量本身）。`onClosePanel(value: string)` 内仍调用 `update({ general: { closePanel: value as Settings['general']['closePanel'] } })`。删除 `M3Radio` import，添加 `SettingChipRow` import。`界面语言` 行不动。

- [ ] **Step 4: 验证**

Run: `npx vitest run tests/windows/settings/GeneralPane.test.ts && npm test && npx vue-tsc --noEmit`
Expected: 全绿；tsc exit 0

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/GeneralPane.vue tests/windows/settings/GeneralPane.test.ts
git commit -m "refactor(settings): use chip row for close behavior"
```

---

### Task 9: 迁移 `PanelPane` 的背景模式到 chip

**Files:**
- Modify: `src/windows/settings/PanelPane.vue:5-38` 及其 import
- Modify: `tests/windows/settings/PanelPane.test.ts`

**Interfaces:**
- Consumes: Task 6 的 `SettingChipRow`（单选）
- Produces: 背景模式选项组为 chip；`setBgMode()`、`chooseImage()`、图片预览条件渲染与写入逻辑不变

- [ ] **Step 1: 写失败测试**

在 `tests/windows/settings/PanelPane.test.ts` 增加：

```ts
it('背景模式改为 chip 且保留图片预览条件渲染', async () => {
  const html = await render()
  expect(html).toContain('跟随主题')
  expect(html).toContain('自定义图片')
  expect(html.match(/<md-filter-chip/g)).toHaveLength(2)
  expect(html).not.toContain('<md-radio')
})
```

- [ ] **Step 2: 确认失败**

Run: `npx vitest run tests/windows/settings/PanelPane.test.ts`
Expected: 新增用例 FAIL（仍渲染 `md-radio`）

- [ ] **Step 3: 迁移模板**

`PanelPane.vue`：把 `背景` 行中的 `.dp-choices` + 两个 `M3Radio` 换成 `<SettingChipRow label="背景" :options="[{ value: 'theme', label: '跟随主题' }, { value: 'image', label: '自定义图片' }]" :model-value="settings.panel.background" @update:model-value="setBgMode" />`；`setBgMode` 的形参按 `SettingChipRow` 的 `string` 结果做类型断言。保留同一 `SettingRow` 内已有的 `<template v-if="settings.panel.background === 'image'">` 图片预览与「选择图片…」按钮，DOM 顺序不变。删除 `M3Radio` import，添加 `SettingChipRow` import。其余行不动。

- [ ] **Step 4: 验证**

Run: `npx vitest run tests/windows/settings/PanelPane.test.ts && npm test && npx vue-tsc --noEmit`
Expected: 全绿；tsc exit 0

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/PanelPane.vue tests/windows/settings/PanelPane.test.ts
git commit -m "refactor(settings): use chip row for panel background mode"
```

---

### Task 10: 迁移 `LlmModelEditor` 的模型类型到 chip

**Files:**
- Modify: `src/windows/settings/LlmModelEditor.vue:5-29` 及其 import
- Create: `tests/windows/settings/LlmModelEditor.test.ts`

**Interfaces:**
- Consumes: Task 6 的 `SettingChipRow`（单选）
- Produces: 模型类型选择为 chip；`setType()` / `withType()` 的字段重置逻辑与所有未提交 WIP 保持原样

- [ ] **Step 1: 写失败测试**

`tests/windows/settings/LlmModelEditor.test.ts`:

```ts
import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import LlmModelEditor from '../../../src/windows/settings/LlmModelEditor.vue'

it('类型 chip 仍走 setType 且保留字段重置', async () => {
  const html = await renderToString(
    h(LlmModelEditor, {
      model: null,
      keySaved: false,
      submit: async () => {},
      close: () => {},
    })
  )
  expect(html.match(/<md-filter-chip/g)).toHaveLength(2)
  expect(html).not.toContain('<md-radio')
  expect(html).toContain('OpenAI 兼容')
  expect(html).toContain('诗酱')
})
```

- [ ] **Step 2: 确认失败**

Run: `npx vitest run tests/windows/settings/LlmModelEditor.test.ts`
Expected: FAIL（仍渲染 `md-radio`）

- [ ] **Step 3: 迁移模板**

`LlmModelEditor.vue`：把 `.dp-choices.type-row` + 两个 `M3Radio` 换成 `<SettingChipRow label="类型" :options="[{ value: 'openai', label: 'OpenAI 兼容' }, { value: 'shijiang', label: '诗酱' }]" :model-value="draft.type" @update:model-value="setType($event as LlmModelType)" />`。原 `data-testid="llm-editor-type-*"` 随 `M3Radio` 一起移除（仓库中没有测试使用它们）。删除 `M3Radio` import，添加 `SettingChipRow` import。`setType()`、`withType()`、其它 `SettingRow` 行、错误提示与按钮都不动。

- [ ] **Step 4: 验证**

Run: `npx vitest run tests/windows/settings/LlmModelEditor.test.ts && npm test && npx vue-tsc --noEmit`
Expected: 新测试 1 passed；全量全绿；tsc exit 0

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/LlmModelEditor.vue tests/windows/settings/LlmModelEditor.test.ts
git commit -m "refactor(settings): use chip row for model type"
```

---

### Task 11: 迁移 `ThemePane` 明暗到 `SettingChipRow` 并最终验收

**Files:**
- Modify: `src/windows/settings/ThemePane.vue:29-41` 及其 import
- Modify: `tests/windows/settings/ThemePane.test.ts`

**Interfaces:**
- Consumes: Task 6 的 `SettingChipRow`（单选，点击已选项不发事件）
- Produces: 明暗三档仍为 chip 且外观不变；`setMode()` 与 `commit()` 写入逻辑不变；设置界面不再有 `md-radio`

- [ ] **Step 1: 写失败测试**

在 `tests/windows/settings/ThemePane.test.ts` 增加：

```ts
it('明暗三档由 SettingChipRow 渲染', async () => {
  const html = await render()
  expect(html.match(/<md-filter-chip/g)).toHaveLength(3)
  expect(html).toContain('aria-label="明暗：跟随系统"')
})
```

- [ ] **Step 2: 确认失败**

Run: `npx vitest run tests/windows/settings/ThemePane.test.ts`
Expected: 新增用例 FAIL（当前 chip 没有 aria-label）

- [ ] **Step 3: 迁移模板**

`ThemePane.vue`：把 `明暗` 行里的 `.dp-choices` + `M3FilterChip` v-for 换成 `<SettingChipRow label="明暗" :options="MODES.map(...)" :model-value="general.colorMode" @update:model-value="setMode($event as Settings['general']['colorMode'])" />`；`MODES` 保持原顺序与文案。删除 `M3FilterChip` import，添加 `SettingChipRow` import。`setMode()` 内的重复点击守卫可由组件承担，但保留 `commit()` 调用不变。其它节、卡片墙、右键菜单、对话框都不动。

- [ ] **Step 4: 确认全部设置页无 radio**

Run: `grep -R "md-radio\|M3Radio" src/windows/settings || echo "none"`
Expected: 无输出（`none`）

- [ ] **Step 5: 最终验收**

Run: `npm test && npx vue-tsc --noEmit && npm run build`
Expected: 全量测试全绿（基线 83/500 + 7 个新组件测试文件）；tsc exit 0；build exit 0

- [ ] **Step 6: 提交**

```bash
git add src/windows/settings/ThemePane.vue tests/windows/settings/ThemePane.test.ts
git commit -m "refactor(settings): use chip row for color mode"
```
