# 设置行组件族设计（2026-12-06）

## 意图与原因

设置页目前靠 `SettingSection` + `SettingRow` + 手写 M3 控件拼装。33 处 `SettingRow` 里，每一处都要重复写 `ariaLabel`、`disabled` 透传、字符串/数字转换、事件选择（`change` 还是 `update:modelValue`），并且 `label` 与控件无障碍名称常常不一致。目标是提供一族「单控件设置行」组件，把这套重复收进组件内部，让各 pane 只描述「这一行是什么设置、值是多少」，从而统一交互与样式，并让以后新增设置项有固定套路。

## 目标

- 提供 7 个组件：`SettingSwitchRow`、`SettingSelectRow`、`SettingTextFieldRow`、`SettingNumberRow`、`SettingSliderRow`、`SettingChoiceRow`、`SettingActionRow`。
- 每个组件统一支持：`label`、描述 `comment`、`disabled`、`size`（行高位）、`modelValue`、`defaultValue`。
- 组件只产出语义值，不写设置、不保存、不弹提示。
- 复用现有 `SettingRow`、`SettingSection`、`src/components/ui/m3/` 包装组件与 `dp-*` 样式类，不新造原生控件。

## 非目标

- 不迁移现有 pane。本批只交付组件与测试；把 pane 改用新组件是后续独立工作。
- 不覆盖多控件/自定义形态：双输入区间、颜色选择器、模型/插件列表、主题卡片墙、右键菜单、对话框 actions。
- 不改变 `useSettings().update()` / `applyPatch()`，不改 emit `update` 与 async `apply` 两种写入契约。
- 不把钳制/归一化搬进组件：`scale`、`idleRotateMs`、`cardBlur`、`cols` 等业务规则继续留在 pane。
- 不改 `SettingRow.vue`、`SettingSection.vue` 的现有实现，包括其中未提交的调试样式（`border: 1px solid red` 等）；新组件不复制这些调试样式。
- 不改 `controls.css :root` 的紧凑 token，不改 `SettingsPage.vue` 的密度恢复块。

## 反目标（做了就算失败）

- 组件内部调用 `saveSettings()`、`invoke()` 或 `emit('dp://settings-changed')`。
- 在组件里写硬编码 `gap: Npx` / `font-size: Npx` 或使用 `--dp-font-*` 别名：样式守门测试会失败。
- 把 `defaultValue` 当成「自动写回设置的初始值」：它只能作为渲染兜底。

## 约束

- 新组件放 `src/windows/settings/layout/`，测试放 `tests/windows/settings/layout/`；`tsconfig.json` 已包含 `tests/**/*.ts`，vitest 默认收集 `tests/` 下所有 `*.test.ts`。
- `tests/styles/spacing.test.ts` 与 `typography.test.ts` 递归扫描 `src/**/*.{vue,css}` 文本，`SETTINGS_DOMAIN = /src\/(windows\/settings|components\/ui)\//` 命中新组件。间距必须写 `gap: var(--dp-space-N, <档值>);`，字号只能用 `--md-sys-typescale-*` 角色变量。
- `vite.config.ts` 把 `md-*` 注册为 custom element；新组件直接使用 M3 包装组件，不新增 MWC tag，因此不改 `register.ts` / `tags.ts` / `register.test.ts`。
- M3 包装组件的事件不对称：`M3TextField` 的 `update:modelValue` 来自 input、`change` 来自 change；`M3Slider` 两者都发（拖动期有内部锁）；`M3Switch`/`M3Select`/`M3Radio` 两者都发；`M3FilterChip` 只有 `update:modelValue`。`M3Select` 的 options 只接受 string。
- `SettingRow.size` 是 `xs|sm|md|lg`（40/48/56/64px，默认 md）；`M3Select.size` 只有 `sm|md|lg`。
- 当前工作树大量未提交改动（`SettingRow` 调试边框、`M3Select.size`、`--dp-row-height-*`、各 pane 的 `comment` 化等），本批不得覆盖或顺手清理。

## 方案取舍

| 方案 | 做法 | 取舍 | 结论 |
|---|---|---|---|
| A：一类型一组件 | 7 个 `.vue`，各自包 `SettingRow` + 对应 M3 控件，props 精确类型化 | 文件多，但类型最强、扩展最清楚、不会牵一发动全身 | **选定** |
| B：单个 `SettingField` + `kind` | 一个组件按 `kind` 分支渲染 | 文件少，但 `options/min/max/step` 挤成联合类型，扩展要改中心分支 | 不选 |
| C：只用 `useSettingRow()` composable | 只抽 label/comment/disabled/ariaLabel，pane 仍自己拼控件 | 改动最小，但不形成组件族 | 不选 |

用户已明确选 A。radio 组与 chip 组在语义上都是「一组选项选一个」，故合并为 `SettingChoiceRow` 一个组件、以 `variant` 区分外观：用户明确保留主题页明暗的 chip 外观，`ThemePane.vue` 不改。这样既不重复选项组逻辑，也不产生视觉改动。

## 组件契约

### 公共约定

- 所有组件的外壳都是 `SettingRow`，透传 `label`、`comment`、`size`。`disabled` 只透传给内部 M3 控件：`SettingRow` 没有该 prop，本批不改它，也不做整行灰化（M3 控件自身的 `:disabled` 表现即禁用反馈）。
- `ariaLabel` 若控件需要，单控件行默认取 `label`，允许调用方覆盖；`SettingChoiceRow` 的每一项用 `${ariaLabel ?? label}：${option.label}`，避免所有选项无名或同名。
- `defaultValue` 只在 `modelValue == null`（`undefined`/`null`）时参与渲染，传给内部控件的兜底值；组件不因为它发事件，也不写回设置。`null` 与 `''` 视为不同的外部值：`''` 是用户清空后的值，不触发兜底。
- 若 `modelValue == null` 且未传 `defaultValue`，按类型取硬兜底：`boolean` → `false`，文本/下拉/单选/chip → `''`，数字行 → `''`（对外仍发 `null`）。`SettingSliderRow` 的 `modelValue` 必填且只能是 `number`，不走兜底。
- `modelValue` 一律通过 `update:modelValue` 发语义值；`change` 表示「提交」（对 `M3TextField` 是 change 事件，对 slider 是松手，其余与 `update:modelValue` 同值）。`SettingActionRow` 发 `click`，没有 modelValue。
- 对外 `attrs`（如 `data-testid`）按 Vue 默认 fallthrough 落到根元素，不显式声明透传。

### 逐组件

| 组件 | 额外 props | 内部控件 | emits |
|---|---|---|---|
| `SettingSwitchRow` | `defaultValue?: boolean` | `M3Switch` | `update:modelValue: boolean`、`change: boolean` |
| `SettingSelectRow` | `options: ReadonlyArray<{value:string;label:string}>`、`defaultValue?: string`；`size` 同时映射给 `M3Select`（`xs→sm`） | `M3Select` | `update:modelValue: string`、`change: string` |
| `SettingTextFieldRow` | `type?: 'text'\|'password'\|'number'\|'search'`、`placeholder?`、`defaultValue?: string` | `M3TextField` | `update:modelValue: string`（input）、`change: string` |
| `SettingNumberRow` | `min?/max?/step?: number`、`placeholder?`、`defaultValue?: number` | `M3TextField type="number"` | `update:modelValue: number\|null`、`change: number\|null`；空串或任何非有限数字（如 `abc`、`1e`、`-`）一律发 `null`，不做钳制 |
| `SettingSliderRow` | `modelValue: number` 必填、`min/max/step: number` 必填、`defaultValue?: number` | `M3Slider` | `update:modelValue: number`、`change: number` |
| `SettingChoiceRow` | `variant: 'radio'\|'chip'` 必填、`options: ReadonlyArray<{value:string;label:string}>`、`defaultValue?: string`；`variant='radio'` 时 `name: string` 必填且每项 id 为 `${name}-${value}`，`variant='chip'` 不需要 `name` | `variant='radio'` → `M3Radio` × n；`variant='chip'` → `M3FilterChip` × n；两者都包在 `dp-choices` 中 | `update:modelValue: string`、`change: string`；chip 变体点击已选中项不发事件 |
| `SettingActionRow` | `actionLabel: string`、`tone?: 'text'\|'outlined'\|'filled'`（默认 text）、可选 `#action` 插槽替换内置按钮 | `md-text-button` / `md-outlined-button` / `md-filled-button` | `click: []` |

`SettingChoiceRow` 的 chip 变体不给 `M3FilterChip` 加新 prop；用 Vue attribute fallthrough 把每项的 aria-label 设为 `${ariaLabel ?? label}：${option.label}`，传到 `md-filter-chip` host。radio 变体保留 `M3Radio` 的 `name`/`id`/`ariaLabel` 约定，外观与现有 `GeneralPane` / `PanelPane` / `LlmModelEditor` 一致。

## 样式约定

- 行壳沿用 `SettingRow`，不在新组件里声明行高或标签宽度。
- 仅按钮组使用 `.dp-choices`；不新增全局 CSS 类；组件样式一律 scoped。
- 密度完全依赖 `.settings-pane` 的级联，不在组件内覆盖 `--md-*` token。
- 禁用态沿用 M3 控件自身 `:disabled`；行级如果需要灰化，只用 token 颜色/`opacity`，不引入旧 `--dp-color-*` 别名。

## 测试与验收

- 每个组件一个 `tests/windows/settings/layout/<Name>.test.ts`，用现有 `renderToString(h(...))` 模式断言：label、comment、ariaLabel、disabled、默认值兜底、控件标签数量（radio/chip）。
- 每个组件断言 `emits` 声明（参照 `M3Dialog.test.ts`），交互语义至少一组 jsdom 测试覆盖：`SettingNumberRow` 空串 → `null`，`SettingChoiceRow` 的 chip 变体重复点击不重复发事件。
- 不写 `vi.mock`；无外部依赖。
- 全量验收：`npm test`、`npx vue-tsc --noEmit`、`npm run build` 均通过，`src` 下仍无 `.test.ts`。

## 留给实现者

- 组件文件具体行数、是否需要抽一个共享的 props 类型文件（建议不抽，7 个组件各自声明更直白）。
- `SettingActionRow` 的 `#action` 插槽在 SSR 下的断言写法按现有 `M3Dialog` slot 测试照抄即可。
- 后续 pane 迁移的先后次序与本批无关，不在本次计划内。
