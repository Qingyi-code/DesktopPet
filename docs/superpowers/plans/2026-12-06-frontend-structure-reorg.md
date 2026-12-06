# 前端目录重组（窗口收拢 + 测试上移）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把窗口独占 UI 收拢到 `src/windows/<window>/`，并把 `src/**/*.test.ts` 全部迁到 `tests/`，不改变运行时行为。

**Architecture:** 以 Tauri 窗口为边界重组 `src/windows`；通用 UI 留在 `src/components/ui`；跨窗口共享的 `WindowChrome` 放入 `src/windows/shared`。测试镜像源码目录放到顶层 `tests/`，`plugins-src` 测试不动。

**Tech Stack:** Vue 3.5、TypeScript 6、Vite 8、Vitest 5、Tauri 2

**Spec:** `docs/superpowers/specs/2026-12-06-frontend-structure-reorg-design.md`

## Global Constraints

- 只移动文件和修改 import；不修改业务逻辑、样式或运行时行为。
- 仅迁移 `src/**/*.test.ts`（68 个）；`plugins-src/**/*.test.js` 保留原地。
- 继续使用相对 import，不新增路径别名。
- 所有命令在仓库根目录执行。
- 每个任务结束必须运行 `npm test` 和 `npx vue-tsc --noEmit`，两者通过才允许提交。
- 提交只写显式路径，禁止 `git add -A`；开始前工作区必须干净。
- 不追改 `docs/superpowers/plans/` 与 `docs/superpowers/specs/` 里的历史路径。
- 迁移前基线：82 个测试文件 / 496 个测试；新增结构守门测试后期望 83 个文件 / 498 个测试。

## Review Focus

- 移动后相对 import 断链：每个任务的 `npm test` 必须重新收集全部测试，不能只看单文件通过。
- `?raw` / `import.meta.glob` 路径漂移：`register.test.ts` 与 `plugin-docs.test.ts` 的路径断言必须仍通过。
- 源码扫描守门测试读错根目录：`tests/styles/*.test.ts` 必须仍扫描 `src/`。
- `main.ts` 窗口入口路径写错：由 `tests/contracts/structure.test.ts` 与 `npm run build` 覆盖。
- `src` 下残留测试：结构守门测试断言 `src` 下没有 `.test.ts`。

---

### Task 1: 建立 tests 根目录的类型检查基线

**Files:**
- Modify: `tsconfig.json:24`
- Test: `npm test`, `npx vue-tsc --noEmit`

**Interfaces:**
- Consumes: 无
- Produces: `tests/**/*.ts` 纳入 TypeScript 检查，后续任务可以移动测试文件

- [ ] **Step 1: 确认工作区干净**

Run: `git status --short`

Expected: 无输出。若有输出，停止并让用户先提交或 stash；尤其不要把 `src-tauri/` 改动混入迁移提交。

- [ ] **Step 2: 运行迁移前基线**

Run: `npm test`

Expected: `Test Files 82 passed (82)`、`Tests 496 passed (496)`。

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 3: 修改 `tsconfig.json` 的 `include`**

把当前：

```json
"include": ["src/**/*.ts", "src/**/*.d.ts", "src/**/*.tsx", "src/**/*.vue"]
```

改成：

```json
"include": ["src/**/*.ts", "src/**/*.d.ts", "src/**/*.tsx", "src/**/*.vue", "tests/**/*.ts"]
```

- [ ] **Step 4: 验证类型检查仍通过**

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 5: Commit**

```bash
git add tsconfig.json
git commit -m "chore: typecheck tests directory"
```

---

### Task 2: 迁移 `lib` 测试到 `tests/lib`

**Files:**
- Move: `src/lib/*.test.ts`（10 个） → `tests/lib/`
- Modify: 这 10 个测试文件里的相对 import
- Test: `tests/lib/*.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `tests` 类型检查配置
- Produces: `tests/lib/` 下 10 个测试，仍引用 `src/lib/` 源码

- [ ] **Step 1: 移动测试文件**

```bash
mkdir -p tests/lib
git mv src/lib/*.test.ts tests/lib/
```

- [ ] **Step 2: 重写同目录源码引用**

在 `tests/lib/*.test.ts` 中，把所有 `from './` 替换为 `from '../../src/lib/`。

`version.test.ts` 的 `../../package.json`、`../../src-tauri/...` 保持原样，因为移动后仍在同一层深度。

- [ ] **Step 3: 验证 import 已重写**

Run: `grep -R "from './" tests/lib`

Expected: 无输出。

- [ ] **Step 4: 运行该组测试**

Run: `npx vitest run tests/lib`

Expected: 10 个测试文件全部通过。

Run: `npm test`

Expected: 82 个测试文件 / 496 个测试全部通过。

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 5: Commit**

```bash
git add tests/lib
git commit -m "refactor: move lib tests under tests"
```

---

### Task 3: 迁移 `services` 测试到 `tests/services`

**Files:**
- Move: `src/services/*.test.ts`（19 个） → `tests/services/`
- Move: `src/services/llm/*.test.ts`（7 个） → `tests/services/llm/`
- Modify: 这 26 个测试文件里的相对 import
- Test: `tests/services/**/*.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `tests` 类型检查配置
- Produces: `tests/services/` 下 26 个测试，`plugin-docs.test.ts` 的仓库路径仍指向根目录

- [ ] **Step 1: 移动测试文件**

```bash
mkdir -p tests/services/llm
git mv src/services/*.test.ts tests/services/
git mv src/services/llm/*.test.ts tests/services/llm/
```

- [ ] **Step 2: 重写 `tests/services/*.test.ts` 的 import**

- `from './` → `from '../../src/services/`
- `from '../lib/` → `from '../../src/lib/`
- `import.meta.glob('../lib/plugin-api.ts'` → `import.meta.glob('../../src/lib/plugin-api.ts'`

`plugin-notes.test.ts`、`plugin-pomodoro.test.ts` 中的 `../../plugins/...`、`plugin-chat.test.ts` 中的 `../../plugins-src/...`、`plugin-docs.test.ts` 中的 `../../docs/...` / `../../{src,plugins,docs,examples}/**/*` 都保持原样。

- [ ] **Step 3: 重写 `tests/services/llm/*.test.ts` 的 import**

- `from './` → `from '../../../src/services/llm/`
- `from '../settings'` → `from '../../../src/services/settings'`

- [ ] **Step 4: 验证 import 已重写**

Run: `grep -R "from './" tests/services`

Expected: 无输出。

Run: `grep -R "from '../lib/" tests/services`

Expected: 无输出。

Run: `grep -R "from '../settings'" tests/services/llm`

Expected: 无输出。

- [ ] **Step 5: 运行该组测试**

Run: `npx vitest run tests/services`

Expected: 26 个测试文件全部通过。

Run: `npm test`

Expected: 82 个测试文件 / 496 个测试全部通过。

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 6: Commit**

```bash
git add tests/services
git commit -m "refactor: move service tests under tests"
```

---

### Task 4: 迁移 `pet` 与 `theme` 测试到 `tests/`

**Files:**
- Move: `src/pet/*.test.ts`（4 个） → `tests/pet/`
- Move: `src/theme/*.test.ts`（5 个） → `tests/theme/`
- Modify: 这 9 个测试文件里的相对 import
- Test: `tests/pet/*.test.ts`、`tests/theme/*.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `tests` 类型检查配置
- Produces: `tests/pet/` 与 `tests/theme/` 下 9 个测试，主题默认 JSON 仍能读 `src/theme/default.json`

- [ ] **Step 1: 移动测试文件**

```bash
mkdir -p tests/pet tests/theme
git mv src/pet/*.test.ts tests/pet/
git mv src/theme/*.test.ts tests/theme/
```

- [ ] **Step 2: 重写 `tests/pet/*.test.ts` 的 import**

把 `from './` 替换为 `from '../../src/pet/`。

- [ ] **Step 3: 重写 `tests/theme/*.test.ts` 的 import**

- `from './` → `from '../../src/theme/`
- `from '../services/` → `from '../../src/services/`
- `new URL('./default.json', import.meta.url)` → `new URL('../../src/theme/default.json', import.meta.url)`

`theme/compile.test.ts` 的 `from './default.json'` 会被第一条规则改成 `from '../../src/theme/default.json'`。

- [ ] **Step 4: 验证 import 已重写**

Run: `grep -R "from './" tests/pet tests/theme`

Expected: 无输出。

Run: `grep -R "from '../services/" tests/theme`

Expected: 无输出。

- [ ] **Step 5: 运行该组测试**

Run: `npx vitest run tests/pet tests/theme`

Expected: 9 个测试文件全部通过。

Run: `npm test`

Expected: 82 个测试文件 / 496 个测试全部通过。

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 6: Commit**

```bash
git add tests/pet tests/theme
git commit -m "refactor: move pet and theme tests under tests"
```

---

### Task 5: 迁移 `styles` 守门测试到 `tests/styles`

**Files:**
- Move: `src/styles/spacing.test.ts` → `tests/styles/spacing.test.ts`
- Move: `src/styles/typography.test.ts` → `tests/styles/typography.test.ts`
- Modify: 两个测试文件的路径读取
- Test: `tests/styles/*.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `tests` 类型检查配置
- Produces: 两个守门测试仍读取 `src/styles/tokens.css` 并扫描整个 `src/`

- [ ] **Step 1: 移动测试文件**

```bash
mkdir -p tests/styles
git mv src/styles/spacing.test.ts tests/styles/
git mv src/styles/typography.test.ts tests/styles/
```

- [ ] **Step 2: 修正 token 与源码根目录路径**

在两个文件中做同样替换：

- `new URL('./tokens.css', import.meta.url)` → `new URL('../../src/styles/tokens.css', import.meta.url)`
- `new URL('..', import.meta.url)` → `new URL('../../src', import.meta.url)`

不要改 `SOURCES['src/...']` 这类键名，它们仍表示仓库内 `src/` 相对路径。

- [ ] **Step 3: 验证路径**

Run: `grep -R "tokens.css" tests/styles`

Expected: 两处都指向 `../../src/styles/tokens.css`。

Run: `grep -R "new URL('../../src'" tests/styles`

Expected: 两个文件各有一处。

- [ ] **Step 4: 运行该组测试**

Run: `npx vitest run tests/styles`

Expected: 9 个测试通过（spacing 5 + typography 4）。

Run: `npm test`

Expected: 82 个测试文件 / 496 个测试全部通过。

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 5: Commit**

```bash
git add tests/styles
git commit -m "refactor: move style guard tests under tests"
```

---

### Task 6: 迁移组件 UI 测试到 `tests/components/ui`

**Files:**
- Move: `src/components/ui/DpRow.test.ts`、`src/components/ui/DpSection.test.ts` → `tests/components/ui/`
- Move: `src/components/ui/m3/*.test.ts`（9 个） → `tests/components/ui/m3/`
- Keep: `src/components/ui/ThemeCard.test.ts` 原地不动，Task 11 随 `ThemeCard.vue` 一起移动
- Modify: 这 11 个测试文件里的相对 import
- Test: `tests/components/ui/**/*.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `tests` 类型检查配置
- Produces: 组件 UI 测试位于 `tests/components/ui/`，`register.test.ts` 仍读取 `src/main.ts`

- [ ] **Step 1: 移动测试文件**

```bash
mkdir -p tests/components/ui/m3
git mv src/components/ui/DpRow.test.ts tests/components/ui/
git mv src/components/ui/DpSection.test.ts tests/components/ui/
git mv src/components/ui/m3/*.test.ts tests/components/ui/m3/
```

- [ ] **Step 2: 重写 `tests/components/ui/*.test.ts` 的 import**

把 `from './` 替换为 `from '../../../src/components/ui/`。

- [ ] **Step 3: 重写 `tests/components/ui/m3/*.test.ts` 的 import**

- `from './` → `from '../../../../src/components/ui/m3/`
- `register.test.ts` 的 `from '../../../main.ts?raw'` → `from '../../../../src/main.ts?raw'`

`register.test.ts` 中的 `../../../../docs/...`、`../../../../plugins-src/**/*` 和 `'../../../../plugins-src/stopwatch/index.js'` 保持原样。

- [ ] **Step 4: 验证 import 已重写**

Run: `grep -R "from './" tests/components/ui`

Expected: 无输出。

Run: `grep -R "from '../../../main.ts?raw'" tests/components/ui`

Expected: 无输出。

- [ ] **Step 5: 运行该组测试**

Run: `npx vitest run tests/components/ui`

Expected: 11 个测试文件全部通过。

Run: `npm test`

Expected: 82 个测试文件 / 496 个测试全部通过。

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 6: Commit**

```bash
git add tests/components
git commit -m "refactor: move component ui tests under tests"
```

---

### Task 7: 迁移面板与设置窗口测试到 `tests/windows`

**Files:**
- Move: `src/windows/panel/useGridWidth.test.ts` → `tests/windows/panel/useGridWidth.test.ts`
- Move: `src/windows/settings/*.test.ts`（8 个） → `tests/windows/settings/`
- Modify: 这 9 个测试文件里的相对 import
- Test: `tests/windows/**/*.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `tests` 类型检查配置
- Produces: 9 个窗口测试位于 `tests/windows/`；`ThemeCard.test.ts` 仍在 `src/components/ui/`，等待 Task 11

- [ ] **Step 1: 移动测试文件**

```bash
mkdir -p tests/windows/panel tests/windows/settings
git mv src/windows/panel/useGridWidth.test.ts tests/windows/panel/
git mv src/windows/settings/*.test.ts tests/windows/settings/
```

- [ ] **Step 2: 重写 `tests/windows/panel/useGridWidth.test.ts` 的 import**

- `from './useGridWidth'` → `from '../../../src/windows/panel/useGridWidth'`
- `from '../../lib/grid'` → `from '../../../src/lib/grid'`

- [ ] **Step 3: 重写 `tests/windows/settings/*.test.ts` 的 import**

- `from './` → `from '../../../src/windows/settings/`
- `from '../../services/` → `from '../../../src/services/`
- `from '../../theme/` → `from '../../../src/theme/`

- [ ] **Step 4: 验证 import 已重写**

Run: `grep -R "from './" tests/windows`

Expected: 无输出。

Run: `grep -R "from '../../services/" tests/windows/settings`

Expected: 无输出。

Run: `grep -R "from '../../theme/" tests/windows/settings`

Expected: 无输出。

- [ ] **Step 5: 运行该组测试**

Run: `npx vitest run tests/windows`

Expected: 9 个测试文件全部通过。

Run: `npm test`

Expected: 82 个测试文件 / 496 个测试全部通过。

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 6: Commit**

```bash
git add tests/windows
git commit -m "refactor: move window tests under tests"
```

---

### Task 8: 收拢宠物窗口

**Files:**
- Move: `src/windows/PetWindow.vue` → `src/windows/pet/PetWindow.vue`
- Modify: `src/main.ts`
- Modify: `src/windows/pet/PetWindow.vue` 的 import
- Test: `npm test`, `npx vue-tsc --noEmit`

**Interfaces:**
- Consumes: Task 1 的测试根目录配置
- Produces: `main.ts` 从 `./windows/pet/PetWindow.vue` 导入宠物窗口

- [ ] **Step 1: 移动文件**

```bash
mkdir -p src/windows/pet
git mv src/windows/PetWindow.vue src/windows/pet/PetWindow.vue
```

- [ ] **Step 2: 修改 `src/main.ts`**

把：

```ts
import PetWindow from './windows/PetWindow.vue'
```

改成：

```ts
import PetWindow from './windows/pet/PetWindow.vue'
```

- [ ] **Step 3: 修正 `PetWindow.vue` 的相对 import**

在 `src/windows/pet/PetWindow.vue` 中：

- `from '../lib/` → `from '../../lib/`
- `from '../pet/` → `from '../../pet/`
- `from '../services/` → `from '../../services/`

- [ ] **Step 4: 验证**

Run: `npm test`

Expected: 82 个测试文件 / 496 个测试全部通过。

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 5: Commit**

```bash
git add src/main.ts src/windows/pet
git commit -m "refactor: colocate pet window"
```

---

### Task 9: 收拢卡片窗口

**Files:**
- Move: `src/windows/CardWindow.vue` → `src/windows/card/CardWindow.vue`
- Move: `src/components/CardHost.vue` → `src/windows/card/CardHost.vue`
- Move: `src/components/CardPlaceholder.vue` → `src/windows/card/CardPlaceholder.vue`
- Modify: `src/main.ts`
- Modify: `src/windows/card/CardWindow.vue`
- Modify: `src/windows/card/CardHost.vue`
- Modify: `src/windows/PanelWindow.vue`（此时仍在 `src/windows/` 根目录）
- Test: `npm test`, `npx vue-tsc --noEmit`

**Interfaces:**
- Consumes: Task 8 已建立窗口子目录模式
- Produces: 卡片窗口入口与 `CardHost` / `CardPlaceholder` 同目录；面板窗口通过 `./card/CardHost.vue` 复用它

- [ ] **Step 1: 移动文件**

```bash
mkdir -p src/windows/card
git mv src/windows/CardWindow.vue src/windows/card/
git mv src/components/CardHost.vue src/components/CardPlaceholder.vue src/windows/card/
```

- [ ] **Step 2: 修改 `src/main.ts`**

把：

```ts
import CardWindow from './windows/CardWindow.vue'
```

改成：

```ts
import CardWindow from './windows/card/CardWindow.vue'
```

- [ ] **Step 3: 修正 `CardWindow.vue` 的 import**

- `from '../components/CardHost.vue'` → `from './CardHost.vue'`
- `from '../lib/` → `from '../../lib/`
- `from '../services/` → `from '../../services/`

- [ ] **Step 4: 修正 `CardHost.vue` 的 import**

- `from '../lib/` → `from '../../lib/`
- `from '../services/` → `from '../../services/`
- `from './CardPlaceholder.vue'` 保持不变

- [ ] **Step 5: 修正 `PanelWindow.vue` 的 CardHost 引用**

在 `src/windows/PanelWindow.vue` 中，把：

```ts
import CardHost from '../components/CardHost.vue'
```

改成：

```ts
import CardHost from './card/CardHost.vue'
```

- [ ] **Step 6: 验证**

Run: `npm test`

Expected: 82 个测试文件 / 496 个测试全部通过。

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 7: Commit**

```bash
git add src/main.ts src/windows/card src/windows/PanelWindow.vue
git commit -m "refactor: colocate card window"
```

---

### Task 10: 收拢面板窗口

**Files:**
- Move: `src/windows/PanelWindow.vue` → `src/windows/panel/PanelWindow.vue`
- Move: `src/components/AddCardDrawer.vue` → `src/windows/panel/AddCardDrawer.vue`
- Move: `src/components/CardFrame.vue` → `src/windows/panel/CardFrame.vue`
- Move: `src/components/UndoBar.vue` → `src/windows/panel/UndoBar.vue`
- Modify: `src/main.ts`
- Modify: `src/windows/panel/PanelWindow.vue`
- Modify: `src/windows/panel/AddCardDrawer.vue`
- Test: `npm test`, `npx vue-tsc --noEmit`

**Interfaces:**
- Consumes: Task 9 的 `src/windows/card/CardHost.vue`
- Produces: 面板窗口入口、抽屉、卡片框、撤销条都位于 `src/windows/panel/`；`WindowChrome` 暂时仍从 `src/components/` 引用，Task 12 统一迁走

- [ ] **Step 1: 移动文件**

```bash
git mv src/windows/PanelWindow.vue src/windows/panel/
git mv src/components/AddCardDrawer.vue src/components/CardFrame.vue src/components/UndoBar.vue src/windows/panel/
```

- [ ] **Step 2: 修改 `src/main.ts`**

把：

```ts
import PanelWindow from './windows/PanelWindow.vue'
```

改成：

```ts
import PanelWindow from './windows/panel/PanelWindow.vue'
```

- [ ] **Step 3: 修正 `PanelWindow.vue` 的 import**

- `from '../components/AddCardDrawer.vue'` → `from './AddCardDrawer.vue'`
- `from '../components/CardFrame.vue'` → `from './CardFrame.vue'`
- `from '../components/CardHost.vue'` → `from '../card/CardHost.vue'`
- `from '../components/UndoBar.vue'` → `from './UndoBar.vue'`
- `from '../components/WindowChrome.vue'` → `from '../../components/WindowChrome.vue'`
- `from './settings/useSettings'` → `from '../settings/useSettings'`
- `from '../lib/` → `from '../../lib/`
- `from '../services/` → `from '../../services/`
- `from './panel/useGridWidth'` → `from './useGridWidth'`

- [ ] **Step 4: 修正 `AddCardDrawer.vue` 的 import**

- `from './ui/m3/M3TextField.vue'` → `from '../../components/ui/m3/M3TextField.vue'`
- `from '../lib/grid'` → `from '../../lib/grid'`

`CardFrame.vue`、`UndoBar.vue` 没有相对 import，不需要改。

- [ ] **Step 5: 验证**

Run: `npm test`

Expected: 82 个测试文件 / 496 个测试全部通过。

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 6: Commit**

```bash
git add src/main.ts src/windows/panel
git commit -m "refactor: colocate panel window"
```

---

### Task 11: 收拢设置窗口并移动 `ThemeCard`

**Files:**
- Move: `src/windows/SettingsWindow.vue` → `src/windows/settings/SettingsWindow.vue`
- Move: `src/components/ui/ThemeCard.vue` → `src/windows/settings/ThemeCard.vue`
- Move: `src/components/ui/ThemeCard.test.ts` → `tests/windows/settings/ThemeCard.test.ts`
- Modify: `src/main.ts`
- Modify: `src/windows/settings/SettingsWindow.vue`
- Modify: `src/windows/settings/ThemePane.vue`
- Modify: `tests/windows/settings/ThemeCard.test.ts`
- Test: `npm test`, `npx vue-tsc --noEmit`

**Interfaces:**
- Consumes: Task 10 的 `src/windows/panel/` 布局
- Produces: 设置窗口入口、设置页、`ThemeCard` 都在 `src/windows/settings/`；`ThemeCard` 测试位于 `tests/windows/settings/`

- [ ] **Step 1: 移动文件**

```bash
git mv src/windows/SettingsWindow.vue src/windows/settings/
git mv src/components/ui/ThemeCard.vue src/windows/settings/
git mv src/components/ui/ThemeCard.test.ts tests/windows/settings/
```

- [ ] **Step 2: 修改 `src/main.ts`**

把：

```ts
import SettingsWindow from './windows/SettingsWindow.vue'
```

改成：

```ts
import SettingsWindow from './windows/settings/SettingsWindow.vue'
```

- [ ] **Step 3: 修正 `SettingsWindow.vue` 的 import**

- `from '../components/WindowChrome.vue'` → `from '../../components/WindowChrome.vue'`
- `from './settings/SettingsPage.vue'` → `from './SettingsPage.vue'`

`WindowChrome` 仍是临时路径，Task 12 统一迁到 `src/windows/shared/`。

- [ ] **Step 4: 修正 `ThemePane.vue` 的 import**

把：

```ts
import ThemeCard from '../../components/ui/ThemeCard.vue'
```

改成：

```ts
import ThemeCard from './ThemeCard.vue'
```

- [ ] **Step 5: 修正移动后的 `ThemeCard.test.ts`**

把：

```ts
import ThemeCard from './ThemeCard.vue'
```

改成：

```ts
import ThemeCard from '../../../src/windows/settings/ThemeCard.vue'
```

- [ ] **Step 6: 验证**

Run: `npm test`

Expected: 82 个测试文件 / 496 个测试全部通过。

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 7: Commit**

```bash
git add src/main.ts src/windows/settings tests/windows/settings/ThemeCard.test.ts
git commit -m "refactor: colocate settings window and theme card"
```

---

### Task 12: 收拢共享 `WindowChrome`

**Files:**
- Move: `src/components/WindowChrome.vue` → `src/windows/shared/WindowChrome.vue`
- Modify: `src/windows/panel/PanelWindow.vue`
- Modify: `src/windows/settings/SettingsWindow.vue`
- Test: `npm test`, `npx vue-tsc --noEmit`

**Interfaces:**
- Consumes: Task 10 的面板窗口、Task 11 的设置窗口
- Produces: 跨窗口共享的 `WindowChrome` 位于 `src/windows/shared/`，两个窗口通过 `../shared/WindowChrome.vue` 引用

- [ ] **Step 1: 移动文件**

```bash
mkdir -p src/windows/shared
git mv src/components/WindowChrome.vue src/windows/shared/
```

- [ ] **Step 2: 修正 `PanelWindow.vue`**

把：

```ts
import WindowChrome from '../../components/WindowChrome.vue'
```

改成：

```ts
import WindowChrome from '../shared/WindowChrome.vue'
```

- [ ] **Step 3: 修正 `SettingsWindow.vue`**

把：

```ts
import WindowChrome from '../../components/WindowChrome.vue'
```

改成：

```ts
import WindowChrome from '../shared/WindowChrome.vue'
```

- [ ] **Step 4: 验证**

Run: `npm test`

Expected: 82 个测试文件 / 496 个测试全部通过。

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

- [ ] **Step 5: Commit**

```bash
git add src/windows/shared src/windows/panel/PanelWindow.vue src/windows/settings/SettingsWindow.vue
git commit -m "refactor: move shared window chrome"
```

`git mv` 后旧路径 `src/components/WindowChrome.vue` 已不存在，不要把它写进 `git add`。

---

### Task 13: 增加结构守门测试并完成最终验证

**Files:**
- Create: `tests/contracts/structure.test.ts`
- Test: `tests/contracts/structure.test.ts`

**Interfaces:**
- Consumes: Task 8–12 的最终目录结构
- Produces: 两条结构断言：`main.ts` 使用新窗口入口路径，`src` 下不再有 `.test.ts`

- [ ] **Step 1: 写结构守门测试**

创建 `tests/contracts/structure.test.ts`：

```ts
import { expect, it } from 'vitest'
// @ts-expect-error type error without @types/node package
import { readdirSync } from 'node:fs'
// @ts-expect-error type error without @types/node package
import { fileURLToPath } from 'node:url'
import mainSource from '../../src/main.ts?raw'

it('main.ts 从各窗口目录导入入口', () => {
  for (const specifier of [
    "import PetWindow from './windows/pet/PetWindow.vue'",
    "import CardWindow from './windows/card/CardWindow.vue'",
    "import PanelWindow from './windows/panel/PanelWindow.vue'",
    "import SettingsWindow from './windows/settings/SettingsWindow.vue'",
  ]) {
    expect(mainSource).toContain(specifier)
  }
})

it('src 下不再保留 colocated 测试', () => {
  const srcDir = fileURLToPath(new URL('../../src', import.meta.url))
  const tests = (readdirSync(srcDir, { recursive: true }) as string[]).filter((path) =>
    path.endsWith('.test.ts')
  )
  expect(tests).toEqual([])
})
```

- [ ] **Step 2: 运行新守门测试**

Run: `npx vitest run tests/contracts/structure.test.ts`

Expected: 2 个测试通过。

- [ ] **Step 3: 运行完整测试**

Run: `npm test`

Expected: `Test Files 83 passed (83)`、`Tests 498 passed (498)`。

- [ ] **Step 4: 运行类型检查和生产构建**

Run: `npx vue-tsc --noEmit`

Expected: exit code 0。

Run: `npm run build`

Expected: exit code 0，`vue-tsc --noEmit` 与 `vite build` 均成功。

- [ ] **Step 5: 检查目录结果**

Run: `find src -name '*.test.ts'`

Expected: 无输出。

Run: `find src/components -maxdepth 1 -type f`

Expected: 无输出；`src/components` 下只剩 `ui/`。

- [ ] **Step 6: Commit**

```bash
git add tests/contracts/structure.test.ts
git commit -m "test: guard window entry paths and test placement"
```

---

## 最终验收清单

- [ ] `src/windows/pet/PetWindow.vue`、`src/windows/card/CardWindow.vue`、`src/windows/panel/PanelWindow.vue`、`src/windows/settings/SettingsWindow.vue` 均存在。
- [ ] `src/windows/shared/WindowChrome.vue` 存在，面板与设置窗口通过它引用。
- [ ] `src/components/` 下只剩 `ui/`。
- [ ] `src` 下没有 `.test.ts`；原 68 个测试位于 `tests/`。
- [ ] `plugins-src/**/*.test.js` 未被移动。
- [ ] `npm test` = 83 个测试文件 / 498 个测试通过。
- [ ] `npx vue-tsc --noEmit` 通过。
- [ ] `npm run build` 通过。
