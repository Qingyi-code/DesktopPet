# Material 3 全量迁移实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 DesktopPet 的颜色来源换成 M3 角色、设置/面板控件换成 `@material/web`，主题改为“种子色 + 变体 + 对比度”生成，并让 `plugins-src/` 的插件改用 M3 token。

**Architecture:** 新增一层薄 M3 包装组件与宿主 UI Kit 注册模块；运行时只写 `--md-sys-color-*`；主题文件升到 v2，保存完整角色表并由 MCU 生成；设置页逐页替换控件，面板/卡片只换颜色与按钮；`plugins/` 已弃用不触碰，只迁移 `plugins-src/`。

**Tech Stack:** Vue 3.5、Vite 8、Vitest 5、Tauri 2、`@material/web@^2.5.0`、`@material/material-color-utilities@^0.4.0`

**Spec:** `docs/superpowers/specs/2026-12-06-material3-migration-design.md`

## Global Constraints

- 颜色唯一来源：`--md-sys-color-*`。迁移完成后 `src/` 中不得再出现 `--dp-color-`（只允许 `card-context.test.ts` / `compile.test.ts` / `runtime.test.ts` 里“旧前缀不再生效”的断言）。
- 保留 `--dp-font-*`（11/12/13/15px）与 `--dp-shape-*`（8/14/20px），不再新增颜色 token。
- `@material/web` 按组件导入；版本固定 `^2.5.0`；不引 `all.js`；不引 Material Symbols 字体。
- 插件契约固定为 UI Kit v1 的 15 个标签；`md-dialog` 只给宿主内部用。插件不得 import/注册 MWC。
- 主题文件 `$version: 2`；`source = { seed, variant, contrast, successSeed? }`；variant 只能是 `tonalSpot|vibrant|expressive|neutral|monochrome`，contrast 只能是 `0|0.5|1`。
- 默认主题：种子 `#0B57D0`、`tonalSpot`、对比度 `0`、success 种子 `#2E6B45`、圆角 `8/14/20px`。
- 加载旧数据时必须把 v1 主题就地补成 v2（只补 `source` 与版本号，不重算颜色）。
- 不扩大设置窗口（720×640）；MWC 默认高度用组件 token 压到 32px 量级。
- `plugins/` 目录不构建、不复制、不删除。插件验收只看 `plugins-src/` 源码与 `dist/` 构建结果。
- 每个任务结束时 `pnpm build` 必须通过；提交只包含该任务列出的文件。

## Review Focus

1. 旧 `settings.json` 里的 v1 主题没有 `source`：加载后主题仍能用、不崩。由 Task 3 的 `settings.test.ts` 锁住。
2. 主题文件里出现未知角色或非字符串值：不能写进 CSS、不能崩。由 Task 3 的 `compile.test.ts` 锁住。
3. 独立卡片窗口/面板窗口若没注册 UI Kit，`md-*` 会渲染成空白元素：`main.ts` 必须在 `createApp` 前 import 注册模块。由 Task 1 的 `register.test.ts` 读源码锁住。
4. 插件卡片窄容器里 `md-outlined-select` 菜单被 `overflow` 裁切：文档必须要求 `menu-positioning="fixed"`。由 Task 10 的文档断言锁住。
5. 720×640 设置窗放不下 M3 默认 40/56px 控件：紧凑 token 必须真实存在。由 Task 12 的 `controls.css` grep 守门 + 手动冒烟锁住。

---

### Task 1: M3 UI Kit 基础设施与开关/单选包装

**Files:**
- Modify: `package.json`、`vite.config.ts`、`src/main.ts`
- Create: `src/components/ui/m3/tags.ts`、`src/components/ui/m3/register.ts`、`src/components/ui/m3/events.ts`
- Create: `src/components/ui/m3/M3Switch.vue`、`src/components/ui/m3/M3Radio.vue`
- Test: `src/components/ui/m3/register.test.ts`、`src/components/ui/m3/events.test.ts`、`src/components/ui/m3/M3Switch.test.ts`、`src/components/ui/m3/M3Radio.test.ts`

**Interfaces:**
- Produces:
  - `M3_UI_TAGS: readonly string[]`（15 个插件可用标签）
  - `M3_HOST_ONLY_TAGS: readonly string[]`（`['md-dialog']`）
  - `readBoolean(target: unknown, key: 'selected' | 'checked'): boolean`
  - `readStringValue(target: unknown): string`
  - `readNumberValue(target: unknown): number`
  - `M3Switch` props `{ modelValue: boolean; disabled?: boolean; ariaLabel: string }`，emits `update:modelValue` / `change`（boolean）
  - `M3Radio` props `{ modelValue: string; value: string; name: string; id: string; disabled?: boolean; ariaLabel: string }`，emits `update:modelValue` / `change`（string）

- [ ] **Step 1: 安装依赖并配置 `md-*` 为自定义元素**

```bash
pnpm add @material/web@^2.5.0
```

`vite.config.ts` 把 `vue()` 改为：

```ts
plugins: [
  vue({
    template: {
      compilerOptions: {
        isCustomElement: (tag: string) => tag.startsWith('md-'),
      },
    },
  }),
],
```

- [ ] **Step 2: 写失败测试**

`register.test.ts`：

```ts
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { M3_HOST_ONLY_TAGS, M3_UI_TAGS } from './tags'

it('UI Kit v1 的 15 个标签齐全', () => {
  expect([...M3_UI_TAGS].sort()).toEqual([
    'md-checkbox',
    'md-divider',
    'md-filled-button',
    'md-filter-chip',
    'md-icon-button',
    'md-list',
    'md-list-item',
    'md-outlined-button',
    'md-outlined-select',
    'md-outlined-text-field',
    'md-radio',
    'md-select-option',
    'md-slider',
    'md-switch',
    'md-text-button',
  ])
  expect(M3_HOST_ONLY_TAGS).toEqual(['md-dialog'])
})

it('main.ts 在 createApp 之前引入注册模块', () => {
  const source = readFileSync(new URL('../../../main.ts', import.meta.url), 'utf8')
  const registerAt = source.indexOf("import './components/ui/m3/register'")
  expect(registerAt).toBeGreaterThan(-1)
  expect(registerAt).toBeLessThan(source.indexOf('createApp'))
})
```

`events.test.ts`：

```ts
import { expect, it } from 'vitest'
import { readBoolean, readNumberValue, readStringValue } from './events'

it('boolean 只在严格 true 时为真', () => {
  expect(readBoolean({ selected: true }, 'selected')).toBe(true)
  expect(readBoolean({ selected: false }, 'selected')).toBe(false)
  expect(readBoolean({ selected: 'true' }, 'selected')).toBe(false)
  expect(readBoolean(null, 'checked')).toBe(false)
})

it('字符串与数字读值', () => {
  expect(readStringValue({ value: 'x' })).toBe('x')
  expect(readStringValue({ value: 3 })).toBe('')
  expect(readStringValue(null)).toBe('')
  expect(readNumberValue({ value: 42 })).toBe(42)
  expect(readNumberValue({ value: '42' })).toBe(42)
  expect(readNumberValue(null)).toBe(0)
})
```

`M3Switch.test.ts`：

```ts
import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import M3Switch from './M3Switch.vue'

it('渲染 md-switch，带 selected 与 aria-label', async () => {
  const html = await renderToString(h(M3Switch, { modelValue: true, ariaLabel: '置顶' }))
  expect(html).toContain('<md-switch')
  expect(html).toContain('aria-label="置顶"')
  expect(html).toContain('selected')
})
```

`M3Radio.test.ts`：

```ts
import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import M3Radio from './M3Radio.vue'

it('radio 用 id + label[for]，并显式 aria-label', async () => {
  const html = await renderToString(
    h(
      M3Radio,
      {
        id: 'close-hide',
        name: 'close-panel',
        value: 'hide',
        modelValue: 'hide',
        ariaLabel: '隐藏',
      },
      () => '隐藏'
    )
  )
  expect(html).toContain('id="close-hide"')
  expect(html).toContain('aria-label="隐藏"')
  expect(html).toContain('<label for="close-hide">隐藏</label>')
})
```

- [ ] **Step 3: 运行测试确认失败**

Run: `pnpm vitest run src/components/ui/m3`
Expected: FAIL，`Cannot find module './tags'` 或组件文件不存在。

- [ ] **Step 4: 实现标签表、事件工具、注册模块与两个包装组件**

`tags.ts` 导出 `M3_UI_TAGS`（按上面断言里的字母序）与 `M3_HOST_ONLY_TAGS = ['md-dialog'] as const`。

`register.ts` 逐个 import 这些 MWC 模块并 re-export 标签表：

```ts
import '@material/web/button/filled-button.js'
import '@material/web/button/outlined-button.js'
import '@material/web/button/text-button.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/checkbox/checkbox.js'
import '@material/web/switch/switch.js'
import '@material/web/radio/radio.js'
import '@material/web/slider/slider.js'
import '@material/web/textfield/outlined-text-field.js'
import '@material/web/select/outlined-select.js'
import '@material/web/select/select-option.js'
import '@material/web/list/list.js'
import '@material/web/list/list-item.js'
import '@material/web/divider/divider.js'
import '@material/web/chips/filter-chip.js'
import '@material/web/dialog/dialog.js'

export { M3_HOST_ONLY_TAGS, M3_UI_TAGS } from './tags'
```

`main.ts` 在其它 import 之后、`await initAppPaths()` 之前加 `import './components/ui/m3/register'`（必须位于 `createApp` 之前）。

`events.ts` 三个函数按测试实现（`readBoolean` 用 `=== true`）。

`M3Switch.vue` 根节点 `<md-switch :selected="modelValue" :disabled="disabled" :aria-label="ariaLabel" @change="onChange" />`，`onChange` 用 `readBoolean(event.currentTarget, 'selected')`，同时 emit `update:modelValue` 与 `change`。

`M3Radio.vue` 根节点 `<span class="m3-radio">`，内部 `<md-radio :id="id" :name="name" :value="value" :checked="modelValue === value" :disabled="disabled" :aria-label="ariaLabel" @change="onChange" />` 与 `<label :for="id"><slot /></label>`；`onChange` 在 `readBoolean(event.currentTarget, 'checked')` 为真时 emit `value`。`.m3-radio` 只加 `display: inline-flex; align-items: center; gap: 6px;`，不复制 M3 视觉。

- [ ] **Step 5: 运行测试确认通过**

Run: `pnpm vitest run src/components/ui/m3`
Expected: PASS（4 个测试文件）。

- [ ] **Step 6: 构建并提交**

Run: `pnpm build`
Expected: `vue-tsc` 与 `vite build` 均通过（此时组件尚未被使用）。若 `vue-tsc` 把 `md-*` 判成未知标签，再在 `tsconfig.json` 顶层补 `"vueCompilerOptions": { "customElements": ["md-switch", "md-radio"] }` 并把后续用到的标签逐个加入；只在确实报错时加。

```bash
git add package.json pnpm-lock.yaml vite.config.ts src/main.ts src/components/ui/m3
git commit -m "feat(m3): add material web ui kit registration and switch/radio wrappers"
```

---

### Task 2: 滑块/下拉/文本框/筛选片/对话框包装

**Files:**
- Create: `src/components/ui/m3/M3Slider.vue`、`M3Select.vue`、`M3TextField.vue`、`M3FilterChip.vue`、`M3Dialog.vue`
- Test: `src/components/ui/m3/M3Slider.test.ts`、`M3Select.test.ts`、`M3TextField.test.ts`、`M3FilterChip.test.ts`、`M3Dialog.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `readBoolean` / `readNumberValue` / `readStringValue`
- Produces:
  - `M3Slider` props `{ modelValue: number; min: number; max: number; step: number; disabled?: boolean; ariaLabel: string; labeled?: boolean }`，emits `update:modelValue` / `change`（number）
  - `M3Select` props `{ modelValue: string; options: ReadonlyArray<{ value: string; label: string }>; ariaLabel: string; disabled?: boolean; menuPositioning?: 'absolute' | 'fixed' | 'popover' }`，emits `update:modelValue` / `change`（string）
  - `M3TextField` props `{ modelValue: string | number; ariaLabel: string; type?: 'text' | 'password' | 'number' | 'search'; placeholder?: string; disabled?: boolean; min?: number; max?: number; step?: number }`，emits `update:modelValue` / `change`（string）
  - `M3FilterChip` props `{ modelValue: boolean; disabled?: boolean }`，emits `update:modelValue`（boolean）
  - `M3Dialog` props `{ open: boolean }`，slots `headline` / `default` / `actions`，emits `cancel` / `closed`

- [ ] **Step 1: 写失败测试**

`M3Slider.test.ts`：

```ts
it('渲染 md-slider 的 min/max/step 与 aria-label', async () => {
  const html = await renderToString(
    h(M3Slider, { modelValue: 12, min: 0, max: 40, step: 1, ariaLabel: '模糊度' })
  )
  expect(html).toContain('<md-slider')
  expect(html).toContain('min="0"')
  expect(html).toContain('max="40"')
  expect(html).toContain('step="1"')
  expect(html).toContain('value="12"')
  expect(html).toContain('aria-label="模糊度"')
})
```

`M3Select.test.ts`：

```ts
it('渲染选项文本与 aria-label', async () => {
  const html = await renderToString(
    h(M3Select, {
      modelValue: 'hide',
      ariaLabel: '关闭面板时',
      options: [
        { value: 'hide', label: '隐藏' },
        { value: 'quit', label: '退出应用' },
      ],
    })
  )
  expect(html).toContain('<md-outlined-select')
  expect(html).toContain('md-select-option')
  expect(html).toContain('隐藏')
  expect(html).toContain('退出应用')
  expect(html).toContain('aria-label="关闭面板时"')
})
```

`M3TextField.test.ts`：

```ts
it('密码框带 type/value/aria-label', async () => {
  const html = await renderToString(
    h(M3TextField, { modelValue: 'secret', type: 'password', ariaLabel: 'API Key' })
  )
  expect(html).toContain('<md-outlined-text-field')
  expect(html).toContain('type="password"')
  expect(html).toContain('value="secret"')
  expect(html).toContain('aria-label="API Key"')
})
```

`M3FilterChip.test.ts`：

```ts
it('选中态渲染 selected', async () => {
  const html = await renderToString(h(M3FilterChip, { modelValue: true }, () => '浅色'))
  expect(html).toContain('<md-filter-chip')
  expect(html).toContain('selected')
  expect(html).toContain('浅色')
})
```

`M3Dialog.test.ts`：

```ts
it('三个 slot 都渲染在 md-dialog 内', async () => {
  const html = await renderToString(
    h(M3Dialog, { open: true }, {
      headline: () => '添加模型',
      default: () => '内容',
      actions: () => '按钮',
    })
  )
  expect(html).toContain('<md-dialog')
  expect(html).toContain('slot="headline"')
  expect(html).toContain('添加模型')
  expect(html).toContain('内容')
  expect(html).toContain('按钮')
})
```

- [ ] **Step 2: 确认失败**

Run: `pnpm vitest run src/components/ui/m3`
Expected: FAIL，找不到 `./M3Slider.vue` 等。

- [ ] **Step 3: 实现五个包装组件**

- `M3Slider.vue`：`<md-slider :value="modelValue" :min="min" :max="max" :step="step" :disabled="disabled" :labeled="labeled" :aria-label="ariaLabel" @change="onChange" />`；`onChange` 用 `readNumberValue(event.currentTarget)` emit。
- `M3Select.vue`：`<md-outlined-select :value="modelValue" :aria-label="ariaLabel" :disabled="disabled" :menu-positioning="menuPositioning ?? 'popover'" @change="onChange">`，子项 `<md-select-option v-for="option in options" :key="option.value" :value="option.value"><div slot="headline">{{ option.label }}</div></md-select-option>`；`onChange` 用 `readStringValue`。
- `M3TextField.vue`：`<md-outlined-text-field :value="String(modelValue)" :type="type ?? 'text'" :aria-label="ariaLabel" :placeholder="placeholder" :disabled="disabled" :min="min" :max="max" :step="step" @input="onInput" @change="onChange" />`；两个事件都用 `readStringValue` emit。
- `M3FilterChip.vue`：`<md-filter-chip :selected="modelValue" :disabled="disabled" @click="onClick"><slot /></md-filter-chip>`；`onClick` emit `!modelValue`。
- `M3Dialog.vue`：`<md-dialog :open="open" @cancel="emit('cancel')" @closed="emit('closed')">`，内部三个带 `slot` 的 `div` 包对应 `<slot>`。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm vitest run src/components/ui/m3`
Expected: PASS（9 个测试文件）。

- [ ] **Step 5: 构建并提交**

Run: `pnpm build`

```bash
git add src/components/ui/m3
git commit -m "feat(m3): add slider, select, text-field, chip and dialog wrappers"
```

---

### Task 3: M3 角色白名单、生成器与主题 v2 编译

**Files:**
- Modify: `package.json`、`src/theme/types.ts`、`src/theme/tokens.ts`、`src/theme/compile.ts`、`src/theme/library.ts`（只做最小的 v2 返回类型适配）、`src/theme/runtime.ts`（仅类型/变量名，逻辑不变）、`src/theme/default.json`、`src/styles/tokens.css`、`src/services/settings.ts`
- Test: `src/theme/generate.test.ts`（新）、`src/theme/compile.test.ts`、`src/theme/runtime.test.ts`、`src/theme/library.test.ts`（字面量补 v2）、`src/services/settings.test.ts`

**Interfaces:**
- Produces:
  - `ThemeVariant = 'tonalSpot' | 'vibrant' | 'expressive' | 'neutral' | 'monochrome'`
  - `ContrastLevel = 0 | 0.5 | 1`
  - `ThemeSource { seed: string; variant: ThemeVariant; contrast: ContrastLevel; successSeed?: string }`
  - `ThemeFile { $version: 2; id; name; source: ThemeSource; shape?; schemes }`
  - `COLOR_ROLES`（37 个标准角色，见 Step 4）、`SUCCESS_ROLES`（4 个）、`COLOR_TOKENS`（41 个）、`isColorToken(name: string): boolean`
  - `DEFAULT_SEED = '#0B57D0'`、`DEFAULT_SUCCESS_SEED = '#2E6B45'`、`DEFAULT_SHAPE`（放 `tokens.ts`，避免 compile 拉进 MCU）
  - `normalizeHex(input: string): string`
  - `generateColors(source: ThemeSource, scheme: SchemeName): Record<string, string>`
  - `buildThemeFile(opts: { id: string; name: string; source: ThemeSource; shape?: Record<string, string> }): ThemeFile`
  - `normalizeThemeFile(raw: unknown): ThemeFile | null`（v1/v2 → v2，只补 source，不重算颜色）
  - `compileTheme(raw, builtin): { theme: ThemeFile; warnings: string[] }`
  - `parseThemeFile(raw, { fallbackId }): { ok: true; theme: ThemeFile } | { ok: false; reason: ParseFailure }`
  - `toCssVars(theme, scheme): Record<string, string>`（`--md-sys-color-*` + `--dp-shape-*`）

- [ ] **Step 1: 安装 MCU 并写失败测试**

先把 `compile.test.ts` / `runtime.test.ts` / `library.test.ts` 顶部的 `builtin` 字面量补成 v2（`$version: 2`、`source: { seed: '#0B57D0', variant: 'tonalSpot', contrast: 0 }`），否则 `vue-tsc` 会因缺 `source` 报错。

```bash
pnpm add @material/material-color-utilities@^0.4.0
```

`package.json` scripts 增加：

```json
"theme:default": "WRITE_DEFAULT_THEME=1 vitest run src/theme/generate.test.ts"
```

`generate.test.ts`：

```ts
import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SEED, DEFAULT_SHAPE, DEFAULT_SUCCESS_SEED, COLOR_TOKENS } from './tokens'
import { buildThemeFile, generateColors, normalizeHex } from './generate'

const source = { seed: DEFAULT_SEED, variant: 'tonalSpot' as const, contrast: 0 as const, successSeed: DEFAULT_SUCCESS_SEED }
const HEX = /^#[0-9a-f]{6}$/

describe('generateColors', () => {
  it('角色齐全且都是 hex', () => {
    const colors = generateColors(source, 'light')
    expect(Object.keys(colors).sort()).toEqual([...COLOR_TOKENS].sort())
    for (const value of Object.values(colors)) expect(value).toMatch(HEX)
  })

  it('同一输入稳定，明暗不同', () => {
    expect(generateColors(source, 'light')).toEqual(generateColors(source, 'light'))
    expect(generateColors(source, 'light').primary).not.toBe(generateColors(source, 'dark').primary)
  })

  it('success 四个扩展角色随明暗变化', () => {
    const light = generateColors(source, 'light')
    const dark = generateColors(source, 'dark')
    expect(light['success']).toMatch(HEX)
    expect(light['on-success']).toMatch(HEX)
    expect(light['success-container']).toMatch(HEX)
    expect(light['on-success-container']).toMatch(HEX)
    expect(light['success']).not.toBe(dark['success'])
  })

  it('normalizeHex 展开三位并转小写', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc')
    expect(normalizeHex('#0B57D0')).toBe('#0b57d0')
  })

  it('默认主题文件与生成结果一致（WRITE_DEFAULT_THEME=1 时重写）', async () => {
    const expected = buildThemeFile({ id: 'default', name: '默认', source, shape: DEFAULT_SHAPE })
    const url = new URL('./default.json', import.meta.url)
    if (process.env.WRITE_DEFAULT_THEME === '1') {
      const { writeFile } = await import('node:fs/promises')
      await writeFile(url, JSON.stringify(expected, null, 2) + '\n')
      return
    }
    const actual = JSON.parse(await readFile(url, 'utf8'))
    expect(actual).toEqual(expected)
  })
})
```

`compile.test.ts` 增加/修改：

```ts
it('v1 主题编译成 v2，source 由 primary 推导', () => {
  const { theme } = compileTheme(
    { $version: 1, id: 'x', name: 'X', schemes: { light: { colors: { primary: '#112233', 'not-a-token': '#fff' } } } },
    builtin
  )
  expect(theme.$version).toBe(2)
  expect(theme.source).toEqual({ seed: '#112233', variant: 'tonalSpot', contrast: 0 })
  expect(theme.schemes.light.colors.primary).toBe('#112233')
  expect(theme.schemes.light.colors['not-a-token']).toBeUndefined()
})

it('toCssVars 只写 md 颜色与 dp 圆角，未知 key 不写', () => {
  const theme = { ...builtin, schemes: { ...builtin.schemes, light: { colors: { primary: '#123456', 'not-a-token': '#fff' } } } }
  const vars = toCssVars(theme, 'light')
  expect(vars['--md-sys-color-primary']).toBe('#123456')
  expect(vars['--dp-color-primary']).toBeUndefined()
  expect(vars['--md-sys-color-not-a-token']).toBeUndefined()
  expect(vars['--dp-shape-radius-md']).toBe('14px')
})
```

`settings.test.ts` 增加：

```ts
it('加载时把 v1 主题补成 v2', () => {
  const s = mergeSettings({
    general: {
      themes: [
        { $version: 1, id: 'old', name: '旧', schemes: { light: { colors: { primary: '#112233' } }, dark: { colors: {} } } },
      ],
    },
  })
  expect(s.general.themes[0].$version).toBe(2)
  expect(s.general.themes[0].source).toEqual({ seed: '#112233', variant: 'tonalSpot', contrast: 0 })
})
```

`runtime.test.ts`：把所有 `--dp-color-*` 断言改成 `--md-sys-color-*`，并加 `expect(vars.has('--dp-color-primary')).toBe(false)`。

- [ ] **Step 2: 确认失败**

Run: `pnpm vitest run src/theme src/services/settings.test.ts`
Expected: FAIL，`generateColors is not a function`、`--md-sys-color-primary` 为 undefined。

- [ ] **Step 3: 写类型、白名单与生成器**

`types.ts` 定义 `ThemeVariant`、`ContrastLevel`、`ThemeSource`、`ThemeFile`（`$version: 2`）。

`tokens.ts` 改为：

```ts
export const COLOR_ROLES = [
  'background', 'on-background',
  'surface', 'on-surface', 'surface-variant', 'on-surface-variant',
  'surface-dim', 'surface-bright',
  'surface-container-lowest', 'surface-container-low', 'surface-container',
  'surface-container-high', 'surface-container-highest',
  'outline', 'outline-variant',
  'inverse-surface', 'inverse-on-surface', 'inverse-primary',
  'shadow', 'scrim', 'surface-tint',
  'primary', 'on-primary', 'primary-container', 'on-primary-container',
  'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
  'tertiary', 'on-tertiary', 'tertiary-container', 'on-tertiary-container',
  'error', 'on-error', 'error-container', 'on-error-container',
] as const
export const SUCCESS_ROLES = [
  'success', 'on-success', 'success-container', 'on-success-container',
] as const
export const COLOR_TOKENS = [...COLOR_ROLES, ...SUCCESS_ROLES] as const
```

`generate.ts`：

- `normalizeHex`：`#abc` 展开、去 `#` 后校验 3/6 位，非法返回 `DEFAULT_SEED`，输出统一小写 `#rrggbb`。
- `generateColors`：`Hct.fromInt(argbFromHex(normalizeHex(source.seed)))` + variant 对应的 `SchemeTonalSpot|SchemeVibrant|SchemeExpressive|SchemeNeutral|SchemeMonochrome` 构造（参数 `isDark = scheme === 'dark'`、`contrastLevel = source.contrast`）；用 `new MaterialDynamicColors()` 的实例方法，按角色名 camelCase 调用 `getArgb(scheme)`，`hexFromArgb` 输出。
- success：`TonalPalette.fromHct(Hct.fromInt(argbFromHex(normalizeHex(source.successSeed ?? DEFAULT_SUCCESS_SEED))))`；light 取 tone `40/100/90/10`，dark 取 `80/20/30/90`，依次对应四个角色。
- `buildThemeFile` 返回 `{ $version: 2, id, name, source, shape, schemes: { light: { colors: generateColors(...) }, dark: { colors: generateColors(...) } } }`。
- `DEFAULT_SHAPE = { 'radius-sm': '8px', 'radius-md': '14px', 'radius-lg': '20px' }`。

- [ ] **Step 4: 写 compile 的迁移与变量映射**

- `normalizeThemeFile(raw)`：非对象或缺 `schemes`/`id` 返回 `null`；`source` 合法（variant 在五种内、contrast 是 0/0.5/1、seed 是 hex）就保留，否则 `{ seed: 首个合法 light.primary ?? DEFAULT_SEED, variant: 'tonalSpot', contrast: 0 }`（无 `successSeed` 键就不写）；颜色按 `COLOR_TOKENS` 白名单过滤，非字符串/空串丢弃；`$version` 一律写 2。
- `compileTheme`：保留现有 `tokenRecord` 的无白名单收集逻辑（以便 unknown 仍进 warning），source 用与 `normalizeThemeFile` 相同的推导规则；再用 `builtin` 同 scheme 补齐缺失角色；id 非法/与内置重名仍回落 `builtin`。
- `toCssVars`：颜色只遍历 `COLOR_TOKENS` 中存在的 key，写成 `--md-sys-color-${key}`；shape 写 `--dp-shape-${key}`。

- [ ] **Step 5: 更新 `services/settings.ts` 的加载迁移**

`mergeSettings` 里，主题数组与 `currentTheme` 都过一遍 `normalizeThemeFile`；返回 `null` 的条目丢弃，`currentTheme` 归一失败写 `null`。

`library.ts` 先做最小适配（完整重构在 Task 5）：`effectiveOf` 返回 `$version: 2` 并带上 `entry.source ?? else` 的 source（缺失时按 v1 规则从 `light.primary` 推导），其它函数继续跑通，`updateToken` / `resetToken` 暂不删除。

- [ ] **Step 6: 生成默认主题并更新 `tokens.css`**

```bash
pnpm theme:default
pnpm vitest run src/theme/generate.test.ts
```

`tokens.css`：14 个 `--dp-color-*` 定义改成 `--md-sys-color-*`，值从新的 `default.json` light schemes 抄；再补 14 个 CSS 兜底角色（M3 baseline 值，仅运行时失败时用）：

```css
--md-sys-color-primary-container: #EADDFF;
--md-sys-color-on-primary-container: #21005D;
--md-sys-color-secondary: #625B71;
--md-sys-color-on-secondary: #FFFFFF;
--md-sys-color-secondary-container: #E8DEF8;
--md-sys-color-on-secondary-container: #1D192B;
--md-sys-color-tertiary: #7D5260;
--md-sys-color-on-tertiary: #FFFFFF;
--md-sys-color-tertiary-container: #FFD8E4;
--md-sys-color-on-tertiary-container: #31111D;
--md-sys-color-error-container: #F9DEDC;
--md-sys-color-on-error-container: #410E0B;
--md-sys-color-inverse-surface: #313033;
--md-sys-color-inverse-on-surface: #F4EFF4;
```

同时加 shape 映射与**临时桥接**（Task 4 删除，加注释 `/* bridge: remove in token sweep */`）：

```css
--md-sys-shape-corner-small: var(--dp-shape-radius-sm);
--md-sys-shape-corner-medium: var(--dp-shape-radius-md);
--md-sys-shape-corner-large: var(--dp-shape-radius-lg);
--md-sys-shape-corner-extra-large: var(--dp-shape-radius-lg);
--md-sys-shape-corner-full: 9999px;
--dp-color-primary: var(--md-sys-color-primary);
/* …其余 13 个 dp 颜色同样指向 md */
```

- [ ] **Step 7: 运行主题测试与构建**

Run: `pnpm vitest run src/theme src/services/settings.test.ts && pnpm build`
Expected: PASS；`default.json` 为 `$version: 2`、含 `source` 与 41 个角色。

- [ ] **Step 8: 提交**

```bash
git add package.json pnpm-lock.yaml src/theme src/styles/tokens.css src/services/settings.ts src/services/settings.test.ts
git commit -m "feat(theme): generate m3 roles and upgrade theme files to v2"
```

---

### Task 4: 全局颜色 token 替换

**Files:**
- Modify: `src/components/AddCardDrawer.vue`、`CardFrame.vue`、`CardPlaceholder.vue`、`UndoBar.vue`、`WindowChrome.vue`、`src/components/ui/ThemeCard.vue`、`src/windows/CardWindow.vue`、`PanelWindow.vue`、`PetWindow.vue`、`src/windows/settings/LlmModelEditor.vue`、`LlmPane.vue`、`PluginsPane.vue`、`SettingsPage.vue`、`ThemePane.vue`、`src/styles/controls.css`、`src/styles/tokens.css`
- Modify: `src/lib/card-context.ts`、`src/lib/plugin-api.ts`（`ThemeAccess.getColor` 注释）
- Test: `src/lib/card-context.test.ts`（新）

**Interfaces:**
- Produces: `colorVarName(token: string): string` —— 以 `--` 开头原样返回，否则返回 `--md-sys-color-${token}`

- [ ] **Step 1: 写失败测试**

`src/lib/card-context.test.ts`：

```ts
import { expect, it } from 'vitest'
import { colorVarName } from './card-context'

it('简写解析到 m3 角色，全名原样返回', () => {
  expect(colorVarName('primary')).toBe('--md-sys-color-primary')
  expect(colorVarName('--md-sys-color-surface')).toBe('--md-sys-color-surface')
  expect(colorVarName('--dp-color-primary')).toBe('--dp-color-primary')
})
```

- [ ] **Step 2: 确认失败**

Run: `pnpm vitest run src/lib/card-context.test.ts`
Expected: FAIL，`colorVarName` 未导出。

- [ ] **Step 3: 实现 `colorVarName` 并替换所有颜色引用**

`card-context.ts` 的 `getColor` 改为 `const name = colorVarName(token)`，并导出该函数。

把下列文件里的 `--dp-color-X` 全部换成 `--md-sys-color-X`（包括 `var()` 的第二参数默认值）：`AddCardDrawer.vue`、`CardFrame.vue`、`CardPlaceholder.vue`、`UndoBar.vue`、`WindowChrome.vue`、`ThemeCard.vue`、`CardWindow.vue`、`PanelWindow.vue`、`PetWindow.vue`、`LlmModelEditor.vue`、`LlmPane.vue`、`PluginsPane.vue`、`SettingsPage.vue`、`ThemePane.vue`、`controls.css`。

`PanelWindow.vue` 的 `.dp-delete` 同时把 `color: #fff` 改成 `color: var(--md-sys-color-on-error)`。

`src/lib/plugin-api.ts` 里 `getColor` 的注释示例改成 `--md-sys-color-primary`。

删除 `tokens.css` 里的 14 行临时 `--dp-color-*` 桥接。

- [ ] **Step 4: 守门 + 构建**

Run:

```bash
! grep -rn -- '--dp-color-' src --include='*.vue' --include='*.ts' \
  | grep -v 'card-context.test.ts' | grep -v 'compile.test.ts' | grep -v 'runtime.test.ts'
pnpm test
pnpm build
```

Expected: grep 无输出（三个测试文件保留“旧前缀不再生效”的断言）；测试与构建通过。

- [ ] **Step 5: 提交**

```bash
git add src/components src/windows src/styles src/lib/card-context.ts src/lib/card-context.test.ts src/lib/plugin-api.ts
git commit -m "refactor(theme): switch ui colors to md-sys-color roles"
```

---

### Task 5: 主题库 v2 与重新生成

**Files:**
- Modify: `src/theme/library.ts`、`src/theme/library.test.ts`、`src/components/ui/ThemeCard.vue`、`src/components/ui/ThemeCard.test.ts`
- Test: 同上两个测试文件

**Interfaces:**
- Consumes: Task 3 的 `generateColors`、`ThemeSource`、`COLOR_TOKENS`
- Produces:
  - `updateShape(general: General, token: string, value: string, builtin: ThemeFile): General`
  - `resetShape(general: General, token: string, builtin: ThemeFile): General`
  - `regenerateTheme(general: General, source: ThemeSource, builtin: ThemeFile): General`
  - `swatchesOf(theme: ThemeFile): { light: string[]; dark: string[] }`（5 个角色）

- [ ] **Step 1: 改写库测试为 v2 并加新用例**

`library.test.ts` 里所有主题字面量补 `$version: 2` 与 `source: { seed: '#0B57D0', variant: 'tonalSpot', contrast: 0 }`；删掉 `updateToken`/`resetToken` 的颜色用例，改为：

```ts
it('形状编辑只改 shape 并置脏', () => {
  const next = updateShape(withThemes([]), 'radius-md', '12px', builtin)
  expect(next.currentTheme?.shape?.['radius-md']).toBe('12px')
  expect(next.themeDirty).toBe(true)
})

it('形状恢复默认', () => {
  const edited = updateShape(withThemes([]), 'radius-md', '12px', builtin)
  expect(resetShape(edited, 'radius-md', builtin).currentTheme?.shape?.['radius-md']).toBe('14px')
})

it('重新生成覆盖两套角色表并更新 source', () => {
  const source = { seed: '#FF0000', variant: 'vibrant' as const, contrast: 0.5 as const }
  const next = regenerateTheme(withThemes([]), source, builtin)
  expect(next.currentTheme?.source).toEqual(source)
  expect(next.currentTheme?.schemes.light.colors.primary).toBe(
    generateColors(source, 'light').primary
  )
  expect(next.themeDirty).toBe(true)
})

it('色卡取 5 个关键角色', () => {
  expect(swatchesOf(builtin).light).toHaveLength(5)
})
```

`ThemeCard.test.ts` 断言色块从 8 格改为 10 格。

- [ ] **Step 2: 确认失败**

Run: `pnpm vitest run src/theme/library.test.ts src/components/ui/ThemeCard.test.ts`
Expected: FAIL，`updateShape` 等未导出。

- [ ] **Step 3: 重写 library 的主题操作**

- `effectiveOf` / `saveCurrent` / `importTheme` / `exportOf` 全部产出 `$version: 2`，并保留/传递 `source`。
- 删除 `updateToken` / `resetToken`；新增 `updateShape` / `resetShape`（只写 `theme.shape`，校验 `isShapeToken`，非法直接返回原对象）。
- `regenerateTheme`：`{ ...currentOf(general, builtin), source, schemes: { light: { colors: generateColors(source, 'light') }, dark: { colors: generateColors(source, 'dark') } } }`，`themeDirty: true`。
- `SWATCH_TOKENS = ['primary', 'surface', 'surface-container-high', 'on-surface', 'error']`。

`ThemeCard.vue` 的 `.swatch-grid` 改为 `grid-template-columns: repeat(5, 1fr)`。

- [ ] **Step 4: 运行测试**

Run: `pnpm vitest run src/theme src/components/ui/ThemeCard.test.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/theme/library.ts src/theme/library.test.ts src/components/ui/ThemeCard.vue src/components/ui/ThemeCard.test.ts
git commit -m "feat(theme): store full m3 role tables and support regeneration"
```

---

### Task 6: 主题页重写与功能面板接收外观设置

**Files:**
- Modify: `src/windows/settings/ThemePane.vue`、`src/windows/settings/PanelPane.vue`、`src/windows/settings/SettingsPage.vue`、`src/styles/controls.css`
- Test: `src/windows/settings/ThemePane.test.ts`（新）、`src/windows/settings/PanelPane.test.ts`（新）

**Interfaces:**
- Consumes: Task 2 的 `M3Slider` / `M3Select` / `M3TextField` / `M3Radio` / `M3Switch`，Task 5 的 `regenerateTheme` / `updateShape` / `resetShape`
- Produces: `PanelPane` props `{ settings: Settings; apply: (patch: SettingsPatch) => Promise<void> }`（不再 emit `update`）

- [ ] **Step 1: 写失败测试**

`ThemePane.test.ts`：

```ts
import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ThemePane from './ThemePane.vue'
import { DEFAULT_SETTINGS } from '../../services/settings'

function render(): Promise<string> {
  const app = createSSRApp({
    render: () => h(ThemePane, { settings: DEFAULT_SETTINGS, apply: async () => {} }),
  })
  return renderToString(app)
}

it('只保留明暗与生成入口，不再逐角色编辑', async () => {
  const html = await render()
  expect(html).toContain('跟随系统')
  expect(html).toContain('种子色')
  expect(html).toContain('对比度')
  expect(html).toContain('重新生成')
  expect(html).not.toContain('配色编辑')
  expect(html).not.toContain('主色上的文字')
})

it('背景/模糊/透明度已移出主题页', async () => {
  const html = await render()
  expect(html).not.toContain('模糊度')
  expect(html).not.toContain('卡片背景透明度')
})
```

`PanelPane.test.ts`：

```ts
import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import PanelPane from './PanelPane.vue'
import { DEFAULT_SETTINGS } from '../../services/settings'

it('面板外观四件套在功能面板页', async () => {
  const html = await renderToString(
    createSSRApp({ render: () => h(PanelPane, { settings: DEFAULT_SETTINGS, apply: async () => {} }) })
  )
  expect(html).toContain('背景')
  expect(html).toContain('模糊度')
  expect(html).toContain('卡片背景透明度')
  expect(html).toContain('列数')
  expect(html).toContain('卡片标题')
})
```

- [ ] **Step 2: 确认失败**

Run: `pnpm vitest run src/windows/settings/ThemePane.test.ts src/windows/settings/PanelPane.test.ts`
Expected: FAIL（主题页仍渲染“配色编辑”和背景行）。

- [ ] **Step 3: 重写 ThemePane**

模板保留“主题库卡片墙 / 导入 / 保存到主题库 / 右键菜单”，删除 `配色编辑` 板块与背景、模糊度、透明度三行。新增：

```text
主题设置   M3FilterChip ×3（跟随系统/浅色/深色）
生成       种子色 input[type=color] + M3TextField(hex)  风格 M3Select(5 项)  对比度 M3Slider(0–1, step .5)
           md-filled-button“重新生成”  + 当前 source 摘要
圆角       radius-sm/md/lg 三行 M3TextField + 恢复默认
```

实现要点：

- `draft = reactive<ThemeSource>({ ...current.value.source })`，`watch(current.value.source, ...)` 同步。
- `canRegenerate` = 三个字段任一与 `current.value.source` 不同；按钮 `:disabled="!canRegenerate"`。
- `regenerate()`：`themeDirty` 为真先 `window.confirm('当前主题有未保存修改，重新生成会覆盖角色表。继续？')`；成功后 `Object.assign(draft, ...)` 并提示“已按新种子重新生成”。
- 「导入」按钮换 `md-outlined-button`，「保存到主题库」换 `md-filled-button`（保留 `save-action` class 控制宽度）；保存命名表单里的确定/取消同样换 md 按钮。
- hex/种子非法时页内提示，不写入。
- 圆角行用 `updateShape(PATCH)` / `resetShape`，仍走 `props.apply`。
- 删除 `COLOR_TOKENS`、`LABELS` 颜色项、`colorOf`、`commitColor` 与逐角色刷新逻辑；保留 `hexOf` 供种子色色块使用。

`SettingsPage.vue` 把 `<PanelPane :settings @update>` 改成 `<PanelPane :settings="settings" :apply="update" />`。

- [ ] **Step 4: 把外观行搬进 PanelPane**

从旧 `ThemePane` 复制 `wallpaperUrl` / `setBgMode` / `chooseImage` / `onBlur` / `onOpacity` 逻辑；模板变为：

```vue
<DpSection title="外观">
  <DpRow label="背景">
    <M3Radio id="panel-bg-theme" name="panel-bg" value="theme" :model-value="settings.panel.background" aria-label="跟随主题" @update:model-value="setBgMode('theme')">跟随主题</M3Radio>
    <M3Radio id="panel-bg-image" name="panel-bg" value="image" :model-value="settings.panel.background" aria-label="自定义图片" @update:model-value="setBgMode('image')">自定义图片</M3Radio>
    <img v-if="wallpaperUrl" class="wallpaper-preview" :src="wallpaperUrl" alt="当前壁纸预览" />
    <md-outlined-button v-if="settings.panel.background === 'image'" @click="chooseImage">选择图片…</md-outlined-button>
  </DpRow>
  <DpRow label="模糊度"><M3Slider :model-value="settings.panel.cardBlur" :min="0" :max="40" :step="1" aria-label="模糊度" @change="onBlur" /></DpRow>
  <DpRow label="卡片背景透明度"><M3Slider :model-value="settings.panel.cardOpacity" :min="0.3" :max="1" :step="0.1" aria-label="卡片背景透明度" @change="onOpacity" /></DpRow>
  <DpRow label="列数"><M3TextField :model-value="settings.panel.cols" type="number" aria-label="列数" @change="onCols" /></DpRow>
  <DpRow label="卡片标题"><M3Switch :model-value="settings.panel.showCardTitle" aria-label="显示卡片标题" @update:model-value="update({ panel: { showCardTitle: $event } })" /></DpRow>
</DpSection>
<DpSection title="布局">重置布局 md-outlined-button</DpSection>
```

`PanelPane` 里定义 `function update(patch: SettingsPatch): void { void props.apply(patch) }`，所有即时写入都走它。

`onBlur` / `onOpacity` 改为接收包装组件 emit 的 number（`function onBlur(value: number)`），四舍五入/夹取后 `await props.apply(...)`，失败写 `.dp-message error`。`onCols` 改为接收 `M3TextField` emit 的字符串：空串回落到当前值，其余 `normalizeCols(Number(value))`。

- [ ] **Step 5: 在 `controls.css` 加 MWC 紧凑 token**

```css
:root {
  --md-filled-button-container-height: 32px;
  --md-outlined-button-container-height: 32px;
  --md-text-button-container-height: 32px;
  --md-outlined-text-field-top-space: 4px;
  --md-outlined-text-field-bottom-space: 4px;
  --md-icon-button-state-layer-height: 28px;
  --md-icon-button-state-layer-width: 28px;
  --md-icon-button-icon-size: 16px;
  --md-filter-chip-container-height: 28px;
}
```

- [ ] **Step 6: 运行测试与构建**

Run: `pnpm vitest run src/windows/settings && pnpm build`
Expected: PASS。

- [ ] **Step 7: 提交**

```bash
git add src/windows/settings/ThemePane.vue src/windows/settings/ThemePane.test.ts src/windows/settings/PanelPane.vue src/windows/settings/PanelPane.test.ts src/windows/settings/SettingsPage.vue src/styles/controls.css
git commit -m "feat(settings): generate themes from seed and move panel appearance to panel pane"
```

---

### Task 7: 通用/宠物/插件/关于页控件替换

**Files:**
- Modify: `src/windows/settings/GeneralPane.vue`、`PetPane.vue`、`PluginsPane.vue`、`AboutPane.vue`、`SettingsPage.vue`
- Test: `src/windows/settings/GeneralPane.test.ts`（新）、`src/windows/settings/PetPane.test.ts`（新）

**Interfaces:**
- Consumes: Task 1/2 的 `M3Switch` / `M3Radio` / `M3Select` / `M3TextField`

- [ ] **Step 1: 写失败测试**

`GeneralPane.test.ts`：SSR 渲染 `DEFAULT_SETTINGS`，断言 `md-radio` 出现 2 次、`md-outlined-select` 出现 1 次、不再含 `dp-select`。

`PetPane.test.ts`：SSR 断言 `md-switch` 出现 2 次、`md-outlined-text-field` 至少 3 次、`md-outlined-select` 出现 1 次。

（`renderToString` 写法同 Task 6；`PetPane` 的 `onMounted` 在 SSR 不执行。）

- [ ] **Step 2: 确认失败**

Run: `pnpm vitest run src/windows/settings/GeneralPane.test.ts src/windows/settings/PetPane.test.ts`
Expected: FAIL，仍渲染 `.dp-select`。

- [ ] **Step 3: 替换控件**

- `GeneralPane`：两条 `DpRadio` → `M3Radio`（id `close-hide` / `close-quit`，name `close-panel`，aria-label 同文案）；界面语言 `<select class="dp-select" disabled>` → `M3Select`（`modelValue="zh-CN"`、`options=[{value:'zh-CN',label:'简体中文'}]`、`disabled`、`aria-label="界面语言"`）。
- `PetPane`：缩放与两个待机间隔输入 → `M3TextField`（`type="number"`，min/max/step 透传，保留 `data-testid`）；置顶/点击穿透 → `M3Switch`；位置 `<select>` → `M3Select`。
- `PluginsPane`：四个 `.dp-btn` → 安装 `md-outlined-button`，其余三个 `md-text-button`（卸载加 `class="danger"`）；`.dp-btn` 样式不再依赖。
- `AboutPane`：打开日志目录 → `md-text-button`。
- `SettingsPage`：只改颜色映射 —— `.nav-item.is-active` 用 `background: var(--md-sys-color-secondary-container)` + `color: var(--md-sys-color-on-secondary-container)`；hover 用 `surface-container`；不改导航结构与宽度。
- 数字输入的处理函数改为接收 `M3TextField` emit 的字符串（`onScale(value: string)`、`onIdleMin/onIdleMax(value: string)`），内部照旧走 `clampScale` / `clampIdleRange`。

- [ ] **Step 4: 替换后自查 + 测试**

```bash
grep -rn 'DpCheck\|DpRadio' src/windows/settings --include='*.vue'
pnpm vitest run src/windows/settings && pnpm build
```

Expected: grep 只剩 `LlmPane.vue` 与 `LlmModelEditor.vue`（Task 8 处理）；测试与构建通过。

- [ ] **Step 5: 提交**

```bash
git add src/windows/settings/GeneralPane.vue src/windows/settings/GeneralPane.test.ts src/windows/settings/PetPane.vue src/windows/settings/PetPane.test.ts src/windows/settings/PluginsPane.vue src/windows/settings/AboutPane.vue src/windows/settings/SettingsPage.vue
git commit -m "feat(settings): migrate general, pet, plugins and about panes to m3 controls"
```

---

### Task 8: 模型页与模型编辑器改用 M3 对话框

**Files:**
- Modify: `src/windows/settings/LlmPane.vue`、`LlmModelEditor.vue`、`SettingsPage.vue`
- Test: `src/windows/settings/LlmPane.test.ts`、`src/components/ui/m3/M3Dialog.test.ts`（Task 2 已有，补一个 cancel 断言）

**Interfaces:**
- Consumes: `M3Switch` / `M3TextField` / `M3Dialog`

- [ ] **Step 1: 补测试**

`LlmPane.test.ts` 增加两条断言（LlmPane 只有开关和按钮）：

```ts
expect(html).toContain('md-switch')
expect(html).toContain('md-filled-button')
```

`M3Dialog.test.ts` 增加：

```ts
it('声明 cancel 事件供父级关闭', () => {
  expect(M3Dialog.emits).toContain('cancel')
})
```

- [ ] **Step 2: 确认失败**

Run: `pnpm vitest run src/windows/settings/LlmPane.test.ts src/components/ui/m3/M3Dialog.test.ts`
Expected: FAIL（`md-switch` 未出现）。

- [ ] **Step 3: 替换 LlmPane 控件**

- 编辑/删除按钮 → `md-text-button`（删除保留 `danger` class）；添加模型 `.model-add` → `md-outlined-button`。
- `DpCheck`（允许插件调用）→ `M3Switch`。
- 测试连接 `dp-btn primary` → `md-filled-button`。

- [ ] **Step 4: 重写 LlmModelEditor 容器**

- 删除 `.editor-backdrop` / `.editor-card` 与 `role="dialog"` 手写属性。
- 根节点改为：

```vue
<M3Dialog :open="true" @cancel="close">
  <template #headline>{{ model ? '编辑模型' : '添加模型' }}</template>
  <div class="editor-body">…类型 radio、字段、错误提示…</div>
  <template #actions>
    <md-text-button data-testid="llm-editor-cancel" @click="close">取消</md-text-button>
    <md-filled-button data-testid="llm-editor-save" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存' }}</md-filled-button>
  </template>
</M3Dialog>
```

- 类型选择 `DpRadio` → `M3Radio`（id `llm-type-openai` / `llm-type-shijiang`，name `llm-model-type`，aria-label 同文案）；所有输入 → `M3TextField`（密码框 `type="password"`，数字框 `type="number"` + min/max/step）；清除按钮 → `md-text-button`。
- 字段宽度由外层控制（给 `md-outlined-text-field` 或所在行设 `width: 220px`），不要依赖不存在的宽度 token。
- 导航不再要求压在模态之上：删除 `SettingsPage` 里“导航 z-index 3 压住编辑浮层”的注释与对应层叠假设（`md-dialog` 自带遮罩）。

- [ ] **Step 5: 运行测试与构建**

Run: `pnpm vitest run src/windows/settings src/components/ui/m3 && pnpm build`
Expected: PASS。

- [ ] **Step 6: 提交**

```bash
git add src/windows/settings/LlmPane.vue src/windows/settings/LlmPane.test.ts src/windows/settings/LlmModelEditor.vue src/components/ui/m3/M3Dialog.test.ts src/windows/settings/SettingsPage.vue
git commit -m "feat(settings): migrate llm pane and editor to m3 dialog"
```

---

### Task 9: 面板、卡片与抽屉的 M3 外观

**Files:**
- Modify: `src/windows/PanelWindow.vue`、`src/windows/CardWindow.vue`、`src/windows/PetWindow.vue`、`src/components/CardFrame.vue`、`CardPlaceholder.vue`、`WindowChrome.vue`、`AddCardDrawer.vue`、`UndoBar.vue`

**Interfaces:**
- Consumes: Task 2 的 `M3TextField`，Task 6 的紧凑 MWC token

- [ ] **Step 1: 面板 toolbar 换 icon-button**

`PanelWindow.vue` 三个 `.dp-icon-btn` → `md-icon-button`（`aria-label` 保留，内容改为 `＋` / `✎`或`✓` / `⚙`）；编辑态不再显示“完成”文字，改用 `✓` 与 `aria-label="完成编辑"`。

网格删除按钮 `.dp-delete` → `md-icon-button`，保留绝对定位与 `aria-label="删除卡片"`；CSS 里给它设置：

```css
.dp-delete {
  --md-icon-button-icon-color: var(--md-sys-color-error);
  --md-icon-button-state-layer-height: 22px;
  --md-icon-button-state-layer-width: 22px;
  --md-icon-button-icon-size: 14px;
}
```

空状态 `.empty-action` → `md-filled-button`；抽屉关闭按钮 → `md-icon-button`；抽屉搜索框 → `M3TextField`（`type="search"`、`placeholder="搜索卡片"`、`aria-label="搜索卡片"`、`v-model` 改成 `:model-value` + `@update:model-value`）。

`WindowChrome.vue` 关闭按钮 → `md-icon-button`，`aria-label="关闭"` 保留。

- [ ] **Step 2: 其余颜色/按钮**

- `CardPlaceholder.vue` 的操作按钮 → `md-text-button`；颜色已在上一步替换为 md。
- `UndoBar.vue` 的“撤销” → `md-text-button`，CSS 高度 24px。
- `CardFrame.vue`、`CardWindow.vue`、`PetWindow.vue` 只保留颜色替换（Task 4 已完成），不再改布局。

- [ ] **Step 3: 构建 + 结构自查**

```bash
pnpm build
grep -rn 'dp-icon-btn' src --include='*.vue'
```

Expected: build 通过；`PanelWindow.vue` / `WindowChrome.vue` / `AddCardDrawer.vue` 不再用 `.dp-icon-btn`。

- [ ] **Step 4: 手动冒烟（Tauri，记录结果）**

Run: `pnpm tauri dev`

检查：面板 toolbar 三个按钮可点且 aria-label 正确；编辑态删除按钮为错误色；空状态按钮为主色；抽屉搜索输入能过滤；撤销条按钮可点；独立卡片窗口能开窗并显示标题栏。若 28px 图标按钮被裁切，调整 `--md-icon-button-state-layer-*` 并在结果里记录实际值。

- [ ] **Step 5: 提交**

```bash
git add src/windows/PanelWindow.vue src/windows/CardWindow.vue src/windows/PetWindow.vue src/components/CardFrame.vue src/components/CardPlaceholder.vue src/components/WindowChrome.vue src/components/AddCardDrawer.vue src/components/UndoBar.vue
git commit -m "feat(panel): apply m3 colors and icon buttons to panel chrome"
```

---

### Task 10: 插件 API 与文档契约

**Files:**
- Modify: `docs/plugin-api.md`、`docs/plugin-guide.md`
- Test: `src/components/ui/m3/register.test.ts`（加文档断言）

**Interfaces:**
- Consumes: Task 1 的 `M3_UI_TAGS` / `M3_HOST_ONLY_TAGS`

- [ ] **Step 1: 写文档守门测试**

`register.test.ts` 增加：

```ts
it('文档写明 UI Kit v1 的每个标签与固定要求', () => {
  const doc = readFileSync(new URL('../../../../docs/plugin-api.md', import.meta.url), 'utf8')
  for (const tag of [...M3_UI_TAGS, ...M3_HOST_ONLY_TAGS]) expect(doc).toContain(tag)
  expect(doc).toContain('Host UI Kit v1')
  expect(doc).toContain('aria-label')
  expect(doc).toContain('menu-positioning="fixed"')
  expect(doc).toContain('禁止')
})

it('插件指南不再出现 dp 颜色示例', () => {
  const doc = readFileSync(new URL('../../../../docs/plugin-guide.md', import.meta.url), 'utf8')
  expect(doc).not.toContain('--dp-color-')
  expect(doc).toContain('--md-sys-color-')
})
```

- [ ] **Step 2: 确认失败**

Run: `pnpm vitest run src/components/ui/m3/register.test.ts`
Expected: FAIL，文档中缺 `md-checkbox` 或仍含 `--dp-color-`。

- [ ] **Step 3: 更新 `docs/plugin-api.md`**

- `getColor` 行：简写解析到 `--md-sys-color-*`；`'--dp-color-primary'` 不再特殊处理，读不到返回空串。
- token 清单一节改为：37 个 M3 角色 + `success*` 四个 + 3 个 shape + 4 个 font；删除 dp 颜色列表。
- 新增 `<a id="ui-kit"></a>## Host UI Kit v1`：15 个可用标签、`md-dialog` 仅宿主内部、属性/事件（`change` 读 `selected`/`checked`/`value`）、`aria-label` 必填（switch/radio/text-field/select）、radio 用 `id` + `label[for]`、`md-outlined-select` 在窄容器设 `menu-positioning="fixed"`、禁止 import/注册 MWC、标签删除属破坏性变更。
- 加示例：

```html
<md-switch aria-label="置顶"></md-switch>
<md-outlined-text-field aria-label="备注" value=""></md-outlined-text-field>
<md-filled-button>保存</md-filled-button>
```

- [ ] **Step 4: 更新 `docs/plugin-guide.md`**

- 所有 `var(--dp-color-*)` 示例换成 `var(--md-sys-color-*)`；canvas 示例改 `card.theme.getColor('primary')` 说明其读 M3 primary。
- 增加一小节“使用宿主 UI Kit”：只写 `md-*` 标签、不打包 MWC、Vite 需 `isCustomElement: tag => tag.startsWith('md-')`；不新增独立教程文件。

- [ ] **Step 5: 跑测试**

Run: `pnpm vitest run src/components/ui/m3/register.test.ts`
Expected: PASS。

- [ ] **Step 6: 提交**

```bash
git add docs/plugin-api.md docs/plugin-guide.md src/components/ui/m3/register.test.ts
git commit -m "docs(plugin): document m3 tokens and host ui kit v1"
```

---

### Task 11: `plugins-src/` 源工程迁移

**Files:**
- Modify: `plugins-src/chat/index.js`、`plugins-src/notes/index.js`、`plugins-src/stopwatch/index.js`、`plugins-src/weather/index.js`、`plugins-src/_template/index.js`
- Modify: `plugins-src/chat/vite.config.js`、`notes/vite.config.js`、`stopwatch/vite.config.js`、`weather/vite.config.js`、`_template/vite.config.js`

**Interfaces:**
- Consumes: Task 10 的 token 与 UI Kit 文档

- [ ] **Step 1: 批量替换颜色 token**

在 5 个 `index.js` 中把 `--dp-color-` 全部替换为 `--md-sys-color-`（`--dp-font-*` / `--dp-shape-*` 不动）。替换后逐个核对 `success`/`error` 等角色名仍存在。

- [ ] **Step 2: 给 5 个 vite 配置加自定义元素规则**

每个 `plugins-src/*/vite.config.js` 里把 `plugins: [vue(), copyManifest]` 改成：

```js
plugins: [
  vue({
    template: {
      compilerOptions: { isCustomElement: (tag) => tag.startsWith('md-') },
    },
  }),
  copyManifest,
],
```

- [ ] **Step 3: 守门**

```bash
! grep -rn -- '--dp-color-' plugins-src --include='*.js' --include='*.vue' | grep -v '/dist/'
git status --short plugins
```

Expected: grep 无输出；`plugins/` 无任何改动。

- [ ] **Step 4: 构建四个插件验证编译**

```bash
cd plugins-src/chat && npx vite build && cd ../notes && npx vite build && cd ../stopwatch && npx vite build && cd ../weather && npx vite build
```

Expected: 四条 build 全部成功；产物只写入各自 `dist/`（gitignored）。

- [ ] **Step 5: 提交**

```bash
git add plugins-src/chat/index.js plugins-src/chat/vite.config.js plugins-src/notes/index.js plugins-src/notes/vite.config.js plugins-src/stopwatch/index.js plugins-src/stopwatch/vite.config.js plugins-src/weather/index.js plugins-src/weather/vite.config.js plugins-src/_template/index.js plugins-src/_template/vite.config.js
git commit -m "refactor(plugins): switch plugin sources to m3 color tokens"
```

---

### Task 12: 清理旧控件、收尾与全量回归

**Files:**
- Delete: `src/components/ui/DpCheck.vue`、`DpCheck.test.ts`、`DpRadio.vue`、`DpRadio.test.ts`
- Modify: `src/styles/controls.css`
- Test: `src/styles` 无测试；靠 grep + `pnpm test` / `pnpm build`

**Interfaces:**
- Consumes: 前 11 个任务全部完成

- [ ] **Step 1: 确认没有旧控件引用**

```bash
grep -rn 'DpCheck\|DpRadio' src --include='*.vue' --include='*.ts'
```

Expected: 只出现在 `src/components/ui/DpCheck*` / `DpRadio*` 自身。

- [ ] **Step 2: 删除旧组件与旧控件样式**

删除 4 个文件。`controls.css` 只保留：

- `:root { color-scheme: light }` 与 `[data-scheme='dark']`
- Task 6 的 MWC 紧凑 token
- `.dp-hint`、`.dp-message`（`.ok` → `--md-sys-color-success`，`.error` → `--md-sys-color-error`）、`.dp-choices`
- 删除 `.dp-select` / `.dp-input` / `.dp-number` / `.dp-range` / `.dp-btn` / `.dp-icon-btn` / `.dp-chip` / `.dp-choice` / `.dp-dot*` 全部规则

- [ ] **Step 3: 确认旧样式类无残留**

```bash
grep -rnE 'class="[^"]*(dp-btn|dp-select|dp-input|dp-range|dp-chip|dp-icon-btn)' src --include='*.vue'
grep -n -- '--md-filled-button-container-height' src/styles/controls.css
```

Expected: 第一条无输出；第二条能匹配到紧凑 token。

- [ ] **Step 4: 全量自动化回归**

```bash
pnpm test
pnpm build
cargo test --manifest-path src-tauri/Cargo.toml
! grep -rn -- '--dp-color-' src --include='*.vue' --include='*.ts' \
  | grep -v 'card-context.test.ts' | grep -v 'compile.test.ts' | grep -v 'runtime.test.ts'
grep -c -- '--md-sys-color-' src/styles/tokens.css
```

Expected: 测试与构建通过；dp 颜色 grep 无输出；`tokens.css` 的 md 变量数 > 0。

- [ ] **Step 5: 手动冒烟（Tauri）**

Run: `pnpm tauri dev`

逐项确认：

1. 七个页签都能打开，720×640 无横向滚动条。
2. 主题页：改种子/风格/对比度 → “重新生成”可点；生成后颜色立即变化；`themeDirty` 时先弹确认；保存/导入/导出可用；v1 旧主题显示不报错。
3. 面板页：背景切自定义图片、选图、模糊度、透明度、列数、卡片标题都即时生效；壁纸删掉后回落到主题 surface。
4. 明暗切换与“跟随系统”下所有面板、卡片、设置页颜色一致。
5. 面板网格 hover/选中/删除/撤销、抽屉搜索与添加、独立卡片窗口正常。
6. 若某处仍显 MWC 默认紫色，说明该窗口未注册 UI Kit：记录窗口名并回到 Task 1 检查 `main.ts` 引入顺序。

- [ ] **Step 6: 提交**

```bash
git add -A src/components/ui src/styles/controls.css
git commit -m "refactor(styles): remove legacy controls and finish m3 cleanup"
```

---

## 计划自查记录

- 规格覆盖：颜色单一来源（T3/T4）、主题 v2 与生成（T3/T5）、主题页 A（T6）、面板外观迁移（T6）、MWC 控件（T1/T2/T6/T7/T8/T9）、UI Kit 与插件（T1/T10/T11）、文档（T10）、清理与回归（T12）。
- 类型一致性：`ThemeSource`/`ThemeFile` 在 T3 定义，T5/T6 只消费；`M3_*` props 在 T1/T2 定义，T6–T9 按同一签名使用。
- 未覆盖风险：MWC 实际视觉、菜单裁切、WebKit 旧版本只能靠 Task 9/12 的手动冒烟，已在 Review Focus 里点名。
