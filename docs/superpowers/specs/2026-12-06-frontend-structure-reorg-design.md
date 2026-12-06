# 前端目录重组（窗口收拢 + 测试上移）— 设计文档

日期：2026-12-06
状态：已批准（用户选择方案 B + 测试方案 3）

## 意图

当前 `src/components/` 同时放着面板窗口独占组件、卡片渲染组件和通用 UI，窗口相关文件需要跨目录查找。目标是把窗口独占 UI 收拢到对应窗口目录，把 `src` 下的测试统一移到顶层 `tests/`，让生产目录只留源码。

## 现状

- `src/windows/` 已有 `pet`/`panel`/`settings` 三个子目录，其中 `settings/` 已按窗口收拢。
- `AddCardDrawer`、`CardFrame`、`UndoBar` 只被 `PanelWindow` 使用，却放在 `src/components/`。
- `CardHost`、`CardPlaceholder` 属于卡片窗口，`CardHost` 同时被面板窗口复用。
- `WindowChrome` 被面板窗口和设置窗口共用。
- `ThemeCard` 只被 `ThemePane` 使用，却放在 `src/components/ui/`。
- `src` 下共有 68 个测试文件，和源码、UI 组件混在同一目录。
- `plugins-src/` 下另有 14 个插件测试文件，属于插件包本身。

## 方案取舍

### 目录组织

- **(a) 轻量归组**：只在 `src/components/` 内按 `panel/`、`card/`、`settings/` 分组。改动小，但窗口入口和组件仍分居两处。
- **(b) 按窗口收拢（选定）**：窗口入口和独占组件放进 `src/windows/<window>/`，跨窗口共享组件放 `src/windows/shared/`，通用 UI 留在 `src/components/ui/`。
- **(c) 全面 feature-first**：`src/features/*` + `src/shared/*`。长期最整齐，但会牵连 `lib/services/theme`，本次不做。

### 测试位置

- **(1) 同目录 `__tests__/`**：改动小，但 UI 目录仍有测试文件夹。
- **(2) UI/窗口测试上移，逻辑测试就近**：生产目录较干净，但规则按测试类型分裂。
- **(3) 全部 `src/**/*.test.ts` 上移 `tests/`（选定）**：`src` 只留源码，规则最简单；代价是所有测试的相对 import 需要重写。

## 目标结构

```text
src/
  windows/
    pet/PetWindow.vue
    panel/
      PanelWindow.vue
      AddCardDrawer.vue
      CardFrame.vue
      UndoBar.vue
      useGridWidth.ts
    card/
      CardWindow.vue
      CardHost.vue
      CardPlaceholder.vue
    settings/
      SettingsWindow.vue
      SettingsPage.vue
      ...
      ThemeCard.vue
    shared/WindowChrome.vue
  components/ui/
    DpRow.vue
    DpSection.vue
    m3/
  lib/ services/ pet/ theme/ styles/
```

## 测试结构

```text
tests/
  components/ui/
    DpRow.test.ts
    DpSection.test.ts
    m3/
      ...
  lib/
  pet/
  services/
    llm/
  styles/
  theme/
  windows/
    panel/useGridWidth.test.ts
    settings/
      ...
      ThemeCard.test.ts
  contracts/structure.test.ts
```

## 约束与非目标

- 只移动文件和改 import，不改业务逻辑、不改运行时行为。
- `plugins-src/**/*.test.js` 保留原地，它们是插件包的一部分，不属于本次前端源码测试迁移。
- 不引入 `@/` 路径别名；继续使用相对 import。
- 不把 `lib/services/pet/theme` 搬进 `features/`。
- 不在本计划里顺手修 UI 样式或组件行为。
- 工作区有未提交改动时不得开始迁移；提交只写显式路径，禁止 `git add -A`。

## 验证

- 迁移前基线：`npm test` = 82 个测试文件 / 497 个测试通过；`npx vue-tsc --noEmit` 通过。
- 迁移后 `src/**/*.test.ts` 为 0；`tests/` 承载 68 个原 `src` 测试。
- 新增结构守门测试后：`npm test` = 83 个测试文件 / 499 个测试通过。
- 最终 `npm run build` 通过。
