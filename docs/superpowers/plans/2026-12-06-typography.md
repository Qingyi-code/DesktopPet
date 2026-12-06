# 排版体系升级（M3 typescale）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 以 M3 type scale 角色（`--md-sys-typescale-*`，M3 默认数值）统一全项目排版，清零硬编码字号，`--dp-font-*` 退化为插件兼容别名。

**Architecture:** 在 `tokens.css` 声明 8 个角色 × 4 属性（MWC 组件编译产物直接消费这些全局变量并带默认值兜底，声明即全局生效）；宿主自有 CSS 按层级映射到角色；新增守门测试断言角色声明与字号硬编码清零。

**Tech Stack:** Vue 3 SFC + 原生 CSS 自定义属性 + vitest（`?raw` / `import.meta.glob` 读源码做守门）。

**Spec:** `docs/superpowers/specs/2026-12-06-typography-design.md`（数值、别名方案、契约决定 (b) 均以 spec 为准）

## Global Constraints

- 分支 `feat/chat-plugin` 续作；`plugins/` 目录不动；不新增依赖。
- 角色数值严格 M3 默认（含 `title-medium` weight **500**）：body-large 1rem/400/1.5rem；body-medium 0.875rem/400/1.25rem；body-small 0.75rem/400/1rem；label-large 0.875rem/500/1.25rem；label-medium 0.75rem/500/1rem；label-small 0.6875rem/500/1rem；title-medium 1rem/500/1.5rem；headline-small 1.5rem/400/2rem。
- 每个 `*-font` 值：`system-ui, -apple-system, 'Segoe UI', sans-serif`。`-tracking` 不声明。
- 宿主代码（`src/`）中不得再出现 `font-size: <数字>px` 字面量与 `--dp-font-` 引用（`tokens.css` 的别名定义除外）。
- `--dp-font-*` 4 个别名保留并指向角色：xs→body-small、sm→body-medium、md→title-medium、lg→label-large。
- 替换写法带兜底：`var(--md-sys-typescale-body-medium-size, 0.875rem)`（兜底 = M3 默认值）。

## Review Focus

1. **16px 输入文字 + 32px 控件高度裁切**——用户输入会被裁掉一半。测试：Task 4 手动冒烟逐个 text-field 输入长文本；预案已在 spec 第 4 节（input-text-size 回退 body-medium）。
2. **dialog 标题 24px 在 420px 编辑器内换行/溢出**——"编辑模型"标题占两行。测试：Task 4 手动冒烟打开模型编辑器。
3. **已安装插件读 `--dp-font-sm` 从 12 变 14px**——插件卡片文字整体变大、可能撑破固定尺寸卡片。测试：Task 4 手动冒烟查看现有插件卡片（无法自动化，记入冒烟清单）。
4. **title-medium 从 600 变 500 后分组标题变轻**——层级感倒退。测试：Task 4 手动冒烟对照设置页分组标题。
5. **抽屉箭头 9→11px 与分组头重叠**——section-head 行内挤压。测试：Task 3 后手动查看抽屉折叠态。

---

### Task 1: 声明 typescale 角色与 dp-font 别名

**Files:**
- Modify: `src/styles/tokens.css`（`:root` 末尾追加角色声明；改写 4 个 dp-font 定义）
- Create: `src/styles/typography.test.ts`

**Interfaces:**
- Produces: `--md-sys-typescale-{body-large,body-medium,body-small,label-large,label-medium,label-small,title-medium,headline-small}-{font,size,weight,line-height}` 共 32 个变量，供 MWC 与后续任务消费。

- [ ] **Step 1: 写失败测试**

`src/styles/typography.test.ts`：

```ts
import { expect, it } from 'vitest'
import tokensCss from './tokens.css?raw'

const ROLES = [
  'body-large',
  'body-medium',
  'body-small',
  'label-large',
  'label-medium',
  'label-small',
  'title-medium',
  'headline-small',
] as const
const PROPS = ['font', 'size', 'weight', 'line-height'] as const

it('声明 8 个 typescale 角色 × 4 个属性（M3 默认值）', () => {
  for (const role of ROLES) {
    for (const prop of PROPS) {
      expect(tokensCss, `${role}-${prop}`).toContain(`--md-sys-typescale-${role}-${prop}:`)
    }
  }
  expect(tokensCss).toContain('--md-sys-typescale-title-medium-weight: 500;')
  expect(tokensCss).toContain('--md-sys-typescale-body-large-size: 1rem;')
  expect(tokensCss).toContain('--md-sys-typescale-label-small-size: 0.6875rem;')
})

it('dp-font 别名指向角色变量', () => {
  expect(tokensCss).toContain('--dp-font-xs: var(--md-sys-typescale-body-small-size);')
  expect(tokensCss).toContain('--dp-font-sm: var(--md-sys-typescale-body-medium-size);')
  expect(tokensCss).toContain('--dp-font-md: var(--md-sys-typescale-title-medium-size);')
  expect(tokensCss).toContain('--dp-font-lg: var(--md-sys-typescale-label-large-size);')
})
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm vitest run src/styles/typography.test.ts`
Expected: FAIL——tokens.css 既无角色声明，dp-font 还是字面量。

- [ ] **Step 3: 实现**

`tokens.css` `:root` 内追加 8 角色 × 4 属性（按 Global Constraints 数值；`-font` 用统一字体栈），并把现有 4 行 `--dp-font-*: <px>` 改写为别名 + `/* deprecated: 插件兼容别名，宿主请用 md-sys-typescale 角色 */` 注释。

- [ ] **Step 4: 运行确认通过**

Run: `pnpm vitest run src/styles/typography.test.ts && pnpm build`
Expected: PASS（MWC 组件开始消费角色变量；构建无错误）。

- [ ] **Step 5: 提交**

```bash
git add src/styles/tokens.css src/styles/typography.test.ts
git commit -m "feat(styles): declare m3 typescale roles and dp-font aliases"
```

---

### Task 2: 设置域字号归位（守门：settings + ui）

**Files:**
- Modify: `src/styles/typography.test.ts`（加域守门断言）
- Modify: `src/styles/controls.css:31,37`、`src/components/ui/DpSection.vue:30`、`DpRow.vue:19`、`ThemeCard.vue:79`、`m3/M3Radio.vue:47`、`src/windows/settings/{SettingsPage,ThemePane,LlmPane,LlmModelEditor,GeneralPane,PanelPane,PluginsPane,PetPane,AboutPane}.vue`（各 pane 的 `dp-font` 行）

**Interfaces:**
- Consumes: Task 1 的 32 个角色变量。
- Produces: 设置域内零 `--dp-font-` 引用、零 `font-size: <n>px` 字面量（守门锁定）。

- [ ] **Step 1: 扩展守门测试（先只锁本任务域）**

`typography.test.ts` 追加：

```ts
const SOURCES = import.meta.glob('../../**/*.{vue,css}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const settingsFiles = Object.entries(SOURCES).filter(([path]) =>
  /src\/(windows\/settings|components\/ui)\//.test(path)
)

it('设置域无 dp-font 引用与硬编码字号', () => {
  for (const [path, source] of settingsFiles) {
    expect(source, path).not.toMatch(/--dp-font-/)
    expect(source, path).not.toMatch(/font-size:\s*\d+px/)
  }
})
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm vitest run src/styles/typography.test.ts`
Expected: FAIL——列出上表文件中的 `dp-font` 命中。

- [ ] **Step 3: 按映射迁移（严格别名一一对应）**

- `xs` → `var(--md-sys-typescale-body-small-size, 0.75rem)`：controls.css dp-hint、ThemeCard card-name、LlmPane:285
- `sm` → `var(--md-sys-typescale-body-medium-size, 0.875rem)`：其余全部 `dp-font-sm` 行（含 DpRow 标签、M3Radio、各 `.pane`、dp-message、menu-item 等）
- `md` → `var(--md-sys-typescale-title-medium-size, 1rem)`：DpSection:30
- 该域内无硬编码字号，本步只剩 dp-font 替换。

- [ ] **Step 4: 运行确认通过**

Run: `pnpm vitest run src/styles src/windows/settings && pnpm build`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/styles/typography.test.ts src/styles/controls.css src/components/ui src/windows/settings
git commit -m "refactor(settings): map pane typography to m3 typescale roles"
```

---

### Task 3: 面板/卡片组件字号归位（守门：全 src）

**Files:**
- Modify: `src/styles/typography.test.ts`（守门扩到全 `src/`）
- Modify: `src/components/WindowChrome.vue:58`、`UndoBar.vue:32`、`AddCardDrawer.vue:217,230,267,294,303,308,316`、`CardPlaceholder.vue:53,58,69`、`src/windows/PetWindow.vue:292,327`、`PanelWindow.vue:618,696,704,736`、`CardWindow.vue:91`

**Interfaces:**
- Consumes: Task 1 角色变量、Task 2 的守门结构（SOURCES 已就绪）。
- Produces: 全 `src/` 无硬编码字号与 dp-font 引用（`tokens.css` 别名定义除外——守门需排除它）。

- [ ] **Step 1: 守门扩到全量并排除别名定义**

`typography.test.ts` 的域过滤改为：除 `tokens.css` 外全部文件断言两条规则（`tokens.css` 仍受"不得有 `font-size: <n>px` 字面量"约束——别名定义不含 font-size，天然满足）。

```ts
const fontFiles = Object.entries(SOURCES).filter(([path]) => !path.endsWith('tokens.css'))

it('全 src 无 dp-font 引用与硬编码字号（别名定义除外）', () => {
  for (const [path, source] of fontFiles) {
    expect(source, path).not.toMatch(/--dp-font-/)
    expect(source, path).not.toMatch(/font-size:\s*\d+px/)
  }
})
```

同时删除 Task 2 的域级断言（被全量覆盖）。settings 域文件如仍有命中回到 Task 3 一并迁移。

- [ ] **Step 2: 运行确认失败**

Run: `pnpm vitest run src/styles/typography.test.ts`
Expected: FAIL——列出 19 处硬编码所在文件。

- [ ] **Step 3: 按位点映射迁移**

| 位点 | 现值 | 替换为 |
|---|---|---|
| WindowChrome:58 窗口标题 | 13px | `var(--md-sys-typescale-title-medium-size, 1rem)` |
| UndoBar:32 消息 | 12px | body-medium-size |
| AddCardDrawer:217 分组头 | 11px | `var(--md-sys-typescale-label-medium-size, 0.75rem)` |
| AddCardDrawer:230 箭头 | 9px | `var(--md-sys-typescale-label-small-size, 0.6875rem)`（守门豁免方式的 spec 决定） |
| AddCardDrawer:267 条目 | 12px | body-medium-size |
| AddCardDrawer:294 默认徽标 / :303 尺寸徽标 | 10px | label-medium-size |
| AddCardDrawer:308 空态提示 | 12px | body-small-size |
| AddCardDrawer:316 脚注 | 11px | label-medium-size |
| CardPlaceholder:53 标题 | 12px | body-medium-size |
| CardPlaceholder:58 消息 | 10px | body-small-size |
| CardPlaceholder:69 按钮 | 10px | label-medium-size |
| PetWindow:292 / PanelWindow:618 标签 | 11px | label-medium-size |
| PetWindow:327 / PanelWindow:704 提示 | 10px | body-small-size |
| PanelWindow:696 通知文字 | 12px | body-medium-size |
| PanelWindow:736 空态标题 | 13px | title-medium-size |
| CardWindow:91 正文 | 12px | body-medium-size |

（10px 位点按语义是"提示"则 body-small、是"徽标"则 label-medium，上表为默认判定；实现者按实际语义可互换这两者，二选一都合规。）

- [ ] **Step 4: 运行确认通过**

Run: `pnpm vitest run src/styles src/components src/windows && pnpm build`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add src/styles/typography.test.ts src/components src/windows
git commit -m "refactor(panel): map panel and card typography to m3 typescale roles"
```

---

### Task 4: 文档更新与全量回归

**Files:**
- Modify: `docs/plugin-api.md`（字号表、typescale 说明、token 计数）
- Modify: `docs/superpowers/specs/2026-12-06-typography-design.md`（无改动则跳过）

**Interfaces:**
- Consumes: Task 1–3 的最终状态（别名值 12/14/16/14px；32 个 typescale 变量）。

- [ ] **Step 1: 更新 `plugin-api.md`**

- 字号表数值更新：`--dp-font-md` 16px、`--dp-font-sm` 14px、`--dp-font-xs` 12px、`--dp-font-lg` 14px；注明"随排版体系升级调整（2026-12）"。`lg` 用途改为"通用强调字号"，加迁移提示：建议改用 `--md-sys-typescale-label-large-size`。
- token 计数更新：颜色 41 + 形状 3 + 字号别名 4 + typescale 角色 32 = 80 个；typescale 一节写明契约地位（spec 决定 (b)）："这些变量随宿主排版调整，不是稳定契约；插件侧稳定的字号承诺走 `--dp-font-*` 别名"。
- `getColor` 简写仍只对颜色 token 生效——typescale 需全名，补一句说明。

- [ ] **Step 2: 全量回归**

Run: `pnpm test && pnpm build && cargo test --manifest-path src-tauri/Cargo.toml`
Expected: 全部通过（既有无关失败 `plugin-docs.test.ts` 照常记录）。

- [ ] **Step 3: 守门复核**

Run: `grep -rnE 'font-size: [0-9]+px' src --include='*.vue' --include='*.css'; grep -rn -- '--dp-font-' src --include='*.vue' --include='*.css' | grep -v tokens.css`
Expected: 两条均无输出。

- [ ] **Step 4: 提交**

```bash
git add docs/plugin-api.md
git commit -m "docs(plugin): update font tokens for typescale migration"
```

---

### Task 5: 手动冒烟（Tauri，记录结果）

- [ ] **Step 1: 运行 `pnpm tauri dev`**（需先停掉占用 1420 端口的既有 Vite 进程）。
- [ ] **Step 2: 逐项核对**：设置七页签字号层级；模型编辑器 dialog 标题不换行；每个 text-field 输入长文本无裁切（裁切则启用 spec 预案）；抽屉折叠/展开、徽标；插件卡片（旧 `--dp-font` 消费者）视觉变化记录；分组标题 500 字重观感。
- [ ] **Step 3: 结果记入 ledger**；若启用回退预案，回 `tokens.css` 补一行并重跑 Task 4 Step 2。
