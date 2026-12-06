# 设置页 M3 密度与间距对齐 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 设置域（`.settings-pane`）MWC 控件恢复 M3 默认密度（按钮/text-field/select 统一 40px 行高，修复风格选择器 56px 偏大），间距按 4dp 网格刻度放大；其他窗口维持全局紧凑密度不变。

**Architecture:** 全局紧凑 token（`controls.css` `:root`）保留，密度恢复通过 `.settings-pane` 作用域的 CSS 自定义属性级联进 MWC shadow DOM（`md-dialog` 不 teleport，同样生效）；间距走 `tokens.css` 新增的 `--dp-space-1..6` 刻度，守门测试用 node:fs 读取源码断言。

**Tech Stack:** Vue 3 scoped CSS + CSS custom properties、@material/web@2.5.0、vitest。

**Spec:** `docs/superpowers/specs/2026-12-06-settings-density-design.md`

## Global Constraints

- @material/web@2.5.0；不改 `src/styles/controls.css` `:root` 的紧凑 token 块（32px/28px 那组）。
- 排版体系（`--md-sys-typescale-*`、`--dp-font-*`）与 `src/styles/typography.test.ts` 不动。
- 所有间距消费统一写作 `var(--dp-space-N, <该档数值>)`（fallback = 该档数值）。
- `src/components/AddCardDrawer.vue` 不改（抽屉维持紧凑密度）。
- 守门测试禁止走 CSS `?raw` 导入（vitest 返回空串），必须 node:fs 读取，仿 `src/styles/typography.test.ts:1-24` 的惯用法（含 `@ts-expect-error` 注释与 `src/` 前缀手拼）。
- 全量回归的既有无关失败：`src/services/plugin-docs.test.ts`（未跟踪的 weather 插件未写文档），忽略即可。

## Review Focus

1. **select 无独立 container-height token**：`md-outlined-select` 在 MWC 2.5 高度由 `md-outlined-field` 的 top/bottom space 决定，写 `--md-outlined-select-container-height` 无效。测试：Task 2 断言 `--md-outlined-field-top-space: 8px;` 存在于 `SettingsPage.vue`。
2. **全局紧凑覆盖被误删** → 抽屉/其他窗口变 40px。测试：Task 2 断言 `controls.css` 仍含 `--md-filled-button-container-height: 32px;`、`--md-filter-chip-container-height: 28px;`、`--md-icon-button-state-layer-height: 28px;`。
3. **最长标签"卡片背景透明度"（7 字 × 14px = 98px）换行** → 104px 列内应单行。测试：Task 3 断言 `flex: 0 0 104px;`；冒烟项目视。
4. **对话框内密度不一致** → `M3Dialog` slot 内容在 `.settings-pane` DOM 内，行高应与 pane 一致 40px。测试：Task 2 的 RESTORE 断言 + 冒烟项。
5. **pane 顶层 24→32px 后窗口高度紧张、滚动增加** → 设计已接受（方向 a 的代价），冒烟确认可接受。

---

### Task 1: 4dp 间距刻度 token + 守门测试骨架

**Files:**
- Modify: `src/styles/tokens.css`（在 `--dp-font-*` 别名块之后插入）
- Create: `src/styles/spacing.test.ts`

**Interfaces:**
- Produces: `--dp-space-1: 4px` … `--dp-space-6: 32px` 六档变量（Task 2-4 消费）；`spacing.test.ts` 的 `SOURCES`/`SETTINGS_DOMAIN` 脚手架（Task 2-4 复用，本任务不引入，见各任务）。

- [ ] **Step 1: Write the failing test**

创建 `src/styles/spacing.test.ts`：

```ts
import { expect, it } from 'vitest'
// @ts-expect-error type error without @types/node package
import { readFileSync } from 'node:fs'
// @ts-expect-error type error without @types/node package
import { fileURLToPath } from 'node:url'

// vitest 对 CSS 导入（含 ?raw）一律返回空，守门只能走文件系统读取
const tokensCss = readFileSync(
  fileURLToPath(new URL('./tokens.css', import.meta.url)),
  'utf8'
)

const SPACE: Array<[string, string]> = [
  ['--dp-space-1', '4px'],
  ['--dp-space-2', '8px'],
  ['--dp-space-3', '12px'],
  ['--dp-space-4', '16px'],
  ['--dp-space-5', '24px'],
  ['--dp-space-6', '32px'],
]

it('声明 4dp 基线网格间距刻度', () => {
  for (const [name, value] of SPACE) {
    expect(tokensCss).toContain(`${name}: ${value};`)
  }
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/styles/spacing.test.ts`
Expected: FAIL（tokens.css 缺少 `--dp-space-*` 声明）

- [ ] **Step 3: Implement spacing scale in `src/styles/tokens.css`**

在 `--dp-font-*` 别名块之后插入（保持文件内注释风格）：

```css
/* 4dp 基线网格间距刻度：仅设置域消费（MWC 无全局 spacing token，自建） */
--dp-space-1: 4px;
--dp-space-2: 8px;
--dp-space-3: 12px;
--dp-space-4: 16px;
--dp-space-5: 24px;
--dp-space-6: 32px;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/styles/spacing.test.ts`
Expected: PASS（1 passed）

- [ ] **Step 5: Commit**

```bash
git add src/styles/tokens.css src/styles/spacing.test.ts
git commit -m "feat(settings): 4dp 间距刻度 token"
```

---

### Task 2: 设置域密度恢复块（含风格选择器修复）

**Files:**
- Modify: `src/windows/settings/SettingsPage.vue`（scoped style 内）
- Test: `src/styles/spacing.test.ts`

**Interfaces:**
- Consumes: Task 1 无直接依赖。
- Produces: `.settings-pane` 作用域的 9 个 MWC token 恢复声明（Task 4 的守门扫描依赖 `SettingsPage.vue` 无硬编码 gap，本任务顺带完成该文件的 gap/padding 转变量）。

- [ ] **Step 1: Write the failing test**

在 `spacing.test.ts` 中、`SPACE` 定义之后加入 `SOURCES` 脚手架与新用例（照搬 `typography.test.ts:15-24` 的递归扫描写法，注意路径键需手拼 `src/` 前缀）：

```ts
// @ts-expect-error type error without @types/node package
import { readdirSync } from 'node:fs'
// @ts-expect-error type error without @types/node package
import { join } from 'node:path'

/** 全部 .vue/.css 源码（`src/` 前缀的相对路径 → 内容），供域级守门扫描 */
const SOURCES: Record<string, string> = {}
{
  const srcDir = fileURLToPath(new URL('..', import.meta.url))
  for (const rel of readdirSync(srcDir, { recursive: true }) as string[]) {
    if (!/\.(vue|css)$/.test(rel)) continue
    const path = `src/${rel}`
    SOURCES[path] = readFileSync(join(srcDir, rel), 'utf8')
  }
}

const RESTORE: Array<[string, string]> = [
  ['--md-filled-button-container-height', '40px'],
  ['--md-outlined-button-container-height', '40px'],
  ['--md-text-button-container-height', '40px'],
  ['--md-outlined-field-top-space', '8px'],
  ['--md-outlined-field-bottom-space', '8px'],
  ['--md-filter-chip-container-height', '32px'],
  ['--md-icon-button-state-layer-height', '40px'],
  ['--md-icon-button-state-layer-width', '40px'],
  ['--md-icon-button-icon-size', '24px'],
]

it('设置域恢复 M3 默认密度且全局紧凑覆盖保留', () => {
  const page = SOURCES['src/windows/settings/SettingsPage.vue']
  for (const [name, value] of RESTORE) {
    expect(page, name).toContain(`${name}: ${value};`)
  }
  // 全局紧凑 token 原样保留：其他窗口维持 32px 密度
  const controls = SOURCES['src/styles/controls.css']
  expect(controls).toContain('--md-filled-button-container-height: 32px;')
  expect(controls).toContain('--md-filter-chip-container-height: 28px;')
  expect(controls).toContain('--md-icon-button-state-layer-height: 28px;')
})
```

（`readdirSync`/`join` 的 import 合并进文件顶部现有 import 区，`@ts-expect-error` 注释逐行保留。）

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/styles/spacing.test.ts`
Expected: 新用例 FAIL（SettingsPage 无恢复块）；既有刻度用例 PASS

- [ ] **Step 3: Implement in `src/windows/settings/SettingsPage.vue` scoped style**

`.settings-pane` 规则改为（在其现有规则上追加自定义属性声明，并按档位转 padding）：

```css
.settings-pane {
  flex: 1;
  min-width: 0;
  overflow: auto;
  border-radius: 12px;
  padding: var(--dp-space-3, 12px) var(--dp-space-4, 16px);
  background: var(--md-sys-color-surface-container-low, #f7f8fa);
  /* 设置域恢复 M3 默认密度：紧凑覆盖只作用于设置窗口之外。
     field top/bottom space 8px 让 text-field 与 select（MWC 2.5 的 select
     无独立 container-height token，高度由 field 决定）与按钮统一 40px 行高，
     修复风格选择器偏大。 */
  --md-filled-button-container-height: 40px;
  --md-outlined-button-container-height: 40px;
  --md-text-button-container-height: 40px;
  --md-outlined-field-top-space: 8px;
  --md-outlined-field-bottom-space: 8px;
  --md-filter-chip-container-height: 32px;
  --md-icon-button-state-layer-height: 40px;
  --md-icon-button-state-layer-width: 40px;
  --md-icon-button-icon-size: 24px;
}
```

同文件其余间距转档（数值不变的只换变量形式）：
- `.settings-body` `gap: 12px` → `gap: var(--dp-space-3, 12px);`
- `.settings-nav` `gap: 4px` → `gap: var(--dp-space-1, 4px);`

不得改动 `controls.css`。

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/styles/spacing.test.ts`
Expected: PASS（2 passed）

- [ ] **Step 5: Commit**

```bash
git add src/windows/settings/SettingsPage.vue src/styles/spacing.test.ts
git commit -m "feat(settings): 设置域恢复 M3 默认密度，修复风格选择器偏大"
```

---

### Task 3: DpSection/DpRow 间距与标签列

**Files:**
- Modify: `src/components/ui/DpSection.vue`（scoped style）
- Modify: `src/components/ui/DpRow.vue`（scoped style）
- Test: `src/styles/spacing.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `--dp-space-*`。
- Produces: DpSection/DpRow 的新间距档位（设置域全部 pane 的观感依赖）。

- [ ] **Step 1: Write the failing test**

```ts
it('DpSection/DpRow 间距走刻度变量', () => {
  const section = SOURCES['src/components/ui/DpSection.vue']
  const row = SOURCES['src/components/ui/DpRow.vue']
  expect(section).toContain('gap: var(--dp-space-4, 16px);')
  expect(section).toContain('gap: var(--dp-space-2, 8px);')
  expect(section).toContain('gap: var(--dp-space-3, 12px);')
  expect(row).toContain('gap: var(--dp-space-3, 12px);')
  expect(row).toContain('gap: var(--dp-space-2, 8px);')
  expect(row).toContain('flex: 0 0 104px;')
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/styles/spacing.test.ts`
Expected: 新用例 FAIL，既有 2 用例 PASS

- [ ] **Step 3: Implement**

`src/components/ui/DpSection.vue`：
- `.dp-section` `gap: 8px` → `gap: var(--dp-space-4, 16px);`
- `.dp-section-head` `gap: 8px` → `gap: var(--dp-space-2, 8px);`
- `.dp-section-actions` `gap: 6px` → `gap: var(--dp-space-2, 8px);`
- `.dp-section-body` `gap: 8px` → `gap: var(--dp-space-3, 12px);`

`src/components/ui/DpRow.vue`：
- `.dp-row` `gap: 8px` → `gap: var(--dp-space-3, 12px);`
- `.dp-row-label` `flex: 0 0 76px` → `flex: 0 0 104px;`（`opacity: 0.7` 保留；最长标签"卡片背景透明度"7 字 × 14px = 98px，单行放下）
- `.dp-row-field` `gap: 8px` → `gap: var(--dp-space-2, 8px);`

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/styles/spacing.test.ts`
Expected: PASS（3 passed）

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/DpSection.vue src/components/ui/DpRow.vue src/styles/spacing.test.ts
git commit -m "feat(settings): DpSection/DpRow 对齐 4dp 网格"
```

---

### Task 4: 各 pane 与残余组件间距落地

**Files:**
- Modify: `src/windows/settings/` 下 7 个 pane：`AboutPane.vue`、`GeneralPane.vue`、`PetPane.vue`、`PanelPane.vue`、`LlmPane.vue`、`PluginsPane.vue`、`ThemePane.vue`
- Modify: `src/components/ui/ThemeCard.vue`、`src/components/ui/m3/M3Radio.vue`、`src/styles/controls.css`
- Test: `src/styles/spacing.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `--dp-space-*`；Task 2 的 `SettingsPage.vue` 已无硬编码 gap。
- Produces: 设置域全量间距变量化（守门扫描覆盖 `src/windows/settings/**` + `src/components/ui/**`）。

**映射规则（唯一依据，不得自行调档）：**
- pane 顶层容器（`.pane`/`.theme-pane`）`gap: 24px` → `gap: var(--dp-space-6, 32px);`
- 其余 `gap: <n>px` 按就近档位：4→space-1、6→space-2、8→space-2、10→space-3、12→space-3、24（非顶层）→space-5
- `ThemePane.vue` 两个非 gap 尺寸顺带校准：`.color-input` `width: 28px`→`40px`、`height: 24px`→`32px`；`.name-input` `height: 32px`→`40px`

- [ ] **Step 1: Write the failing tests**

```ts
const PANES = [
  'src/windows/settings/AboutPane.vue',
  'src/windows/settings/GeneralPane.vue',
  'src/windows/settings/PetPane.vue',
  'src/windows/settings/PanelPane.vue',
  'src/windows/settings/LlmPane.vue',
  'src/windows/settings/PluginsPane.vue',
  'src/windows/settings/ThemePane.vue',
]

it('设置 pane 顶层间距为 32px 档', () => {
  for (const path of PANES) {
    expect(SOURCES[path], path).toContain('gap: var(--dp-space-6, 32px);')
  }
})

it('设置域无硬编码 gap', () => {
  const SETTINGS_DOMAIN = /src\/(windows\/settings|components\/ui)\//
  for (const [path, source] of Object.entries(SOURCES)) {
    if (!SETTINGS_DOMAIN.test(path)) continue
    expect(source, path).not.toMatch(/gap:\s*\d+px/)
  }
  expect(SOURCES['src/styles/controls.css']).not.toMatch(/gap:\s*\d+px/)
})
```

（`SETTINGS_DOMAIN` 可提升到 Task 2 引入 `SOURCES` 时定义的常量区；`PANES` 放在用例之前。）

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/styles/spacing.test.ts`
Expected: 两个新用例 FAIL（pane 仍为 24px；`components/ui` 与 panes 内仍有硬编码 gap），既有 3 用例 PASS

- [ ] **Step 3: Implement per the mapping rules**

硬编码 gap 清单（当前实测，执行时以扫描结果为准）：
- 7 个 pane 顶层 `.pane`/`.theme-pane`：`gap: 24px` → space-6（`AboutPane.vue:54`、`PanelPane.vue:177`、`LlmPane.vue:248`、`GeneralPane.vue:57`、`PetPane.vue:150`、`PluginsPane.vue:117`、`ThemePane.vue:516`）
- `ThemePane.vue:523/570` `8px` → space-2；`532` `4px` → space-1；`545` `10px` → space-3；`564/591` `6px` → space-2
- `LlmPane.vue:255/302` `6px` → space-2；`261` `8px` → space-2
- `PluginsPane.vue:123` `8px` → space-2；`163` `4px` → space-1
- `LlmModelEditor.vue:203` `12px` → space-3（在 `src/windows/settings/` 内，被扫描覆盖）
- `ThemeCard.vue:57/78` `4px` → space-1
- `M3Radio.vue:46` `6px` → space-2
- `controls.css` `.dp-choices` `gap: 10px` → `gap: var(--dp-space-3, 12px);`（该类仅设置域使用；`:root` 紧凑块不动）
- `ThemePane.vue` `.color-input` `width: 28px`→`40px`、`height: 24px`→`32px`；`.name-input` `height: 32px`→`40px`

不改 `src/components/AddCardDrawer.vue`（不在扫描域内）。

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/styles/spacing.test.ts`
Expected: PASS（5 passed）

- [ ] **Step 5: Commit**

```bash
git add src/windows/settings src/components/ui/ThemeCard.vue src/components/ui/m3/M3Radio.vue src/styles/controls.css src/styles/spacing.test.ts
git commit -m "feat(settings): 设置 pane 间距对齐 4dp 网格"
```

---

### Task 5: 全量回归与手动冒烟

**Files:**
- 无代码改动（验证任务）

- [ ] **Step 1: 全量测试**

Run: `pnpm test`
Expected: 全部通过，仅 `src/services/plugin-docs.test.ts` 既有失败可忽略

- [ ] **Step 2: 构建**

Run: `pnpm build`
Expected: 成功

- [ ] **Step 3: Tauri 手动冒烟**（需先关闭占用 1420 端口的旧 Vite 进程，再 `pnpm tauri dev`）

核对清单：
1. 主题页"风格"下拉与相邻控件同高（40px）；任一文本输入框（如 PanelPane 的名称输入）也与相邻按钮同高——text-field 有 :host 桥接 token，须与 select 一并验证
2. "卡片背景透明度"标签（PanelPane）单行不换行
3. 各 pane 分区标题与内容拉开、行距放大，同窗口行数变少但可接受
4. 设置内模型编辑对话框（LlmModelEditor）行高与 pane 一致
5. 明暗两主题下无错位
6. 抽屉（AddCardDrawer）控件仍为紧凑 32px 密度，未受影响

无代码提交。
