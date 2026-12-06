# 插件适配 M3 主题系统 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把宿主 UI Kit（15 个 MWC 组件 + token 面）作为稳定契约写进 `docs/plugin-api.md`，并让 stopwatch/weather/chat 三个内置插件"能用则用"换上 MWC 组件（notes 整体保留手搓），构建产物同步到已安装副本。

**Architecture:** 契约文档吸收重组既有 "Host UI Kit v1" 章节 + 补间距/密度/运行环境条款，`register.test.ts` 守门防漂移；三个插件的 Vue 组件把匹配的手搓控件逐个替换为 MWC 标签（`isCustomElement` 已配，Shadow DOM 内直接可用），替换后删除对应手搓样式；每个插件迁移完即重建（vite lib 单 ESM）并覆盖 `plugins/<id>/` 安装副本。

**Tech Stack:** Vue 3 SFC + vite lib 构建、@material/web@2.5.0（宿主注册，插件零依赖）、vitest（SSR renderToString 断言结构）。

**Spec:** `docs/superpowers/specs/2026-12-06-plugin-m3-adoption-design.md`

## Global Constraints

- 组件白名单 = `src/components/ui/m3/tags.ts` 的 `M3_UI_TAGS` 15 个；`md-dialog` 为宿主专属，插件禁用（`M3_HOST_ONLY_TAGS`）。
- 插件源码禁止 `import '@material/web/...'` 与自行 `customElements.define`（Task 1 加守门扫描 `plugins-src/**/*.{js,vue}`）。
- `aria-label` 必填：text-field / select / switch / radio（契约原文）；本轮迁移的 `md-icon-button` 一并加。
- select 在窄容器需 `menu-positioning="fixed"`（chat 三个下拉都加）。
- MWC `change` 事件无 `detail`：读值从元素属性取（select/text-field 读 `value`）。
- 插件样式只能写在 `index.js` 的 `STYLE` 字符串里；SFC 内不得写 `<style>` 块（lib 模式会把 SFC 样式抽成宿主不加载的 dist/style.css）。
- 构建部署链：`cd plugins-src/<id> && pnpm exec vite build`（产出 `dist/index.js` + `dist/manifest.json`）→ 覆盖 `plugins/<id>/` 同名文件 → 提交前 `cmp dist/index.js ../../plugins/<id>/index.js` 验证一致。
- 迁移例外（保留手搓，不得替换）：notes 全部；stopwatch `.tm-field` 数字输入；chat 的 `.chat-input`（自动增高无边框 textarea）、`.chat-attach-del`、`.chat-thumb`、`.chat-lightbox`/`.chat-assistant-panel` 遮罩、`.chat-assistant-btn`、`.chat-assistant-item`/`.chat-assistant-menu`、`.chat-side-item-del`（armed 两态）、`.chat-rename`、`.chat-prompt`。
- 颜色已全部走 token，本轮不动字号（weather 6 档手写字号保留）；`plugins-src/` 未跟踪文件随各插件任务入库。
- 完成后 `pnpm test` 全绿（含既有失败 `plugin-docs.test.ts`，由 Task 5 转绿，不允许残留失败）。

## Review Focus

1. **select 弹层裁切**：chat 三个下拉在窄卡/640px 容器里弹层可能被裁——契约要求 `menu-positioning="fixed"`。测试：Task 4 的 ComposeBox.test 断言 `menu-positioning="fixed"` 出现。
2. **插件自行引入 MWC**：重复注册抛 `NotSupportedError` 且卡片挂载失败。测试：Task 1 扫描 `plugins-src/**/*.{js,vue}` 不含 `@material/web`。
3. **weather 身份归位后布局兼容**：用户现有卡片引用 `pluginId=com.desktoppet.weather` + `cardId=weather`，id 改错即丢布局。测试：Task 3 `manifest.test.js` 断言 id 与 cardId。
4. **构建产物与安装副本脱节**：改了源码忘拷 `plugins/`，用户看不到新 UI。验证：Task 2/3/4 每个都有 `cmp` 步骤；Task 6 冒烟核对。
5. **aria-label 缺失**（可访问性回归）：MWC 是 shadow DOM，`<label>` 包不住。测试：Task 4 ComposeBox.test 断言三个下拉各带 `aria-label`。

---

### Task 1: 契约文档重组与守门

**Files:**
- Modify: `docs/plugin-api.md`（token 章节 + Host UI Kit v1 章节）
- Test: `src/components/ui/m3/register.test.ts`

**Interfaces:**
- Consumes: 既有 `pluginApiDoc`（`register.test.ts:3` 的 `?raw` 导入）。
- Produces: 契约文档中 `--dp-space-1..6`、9 个密度 token 名、`Shadow DOM`、`engines` 等字面量（后续任务与守门依赖）；`pluginSources` 扫描脚手架。

- [ ] **Step 1: Write the failing test**

在 `register.test.ts` 顶部（既有 import 之后）加脚手架与两个用例：

```ts
const pluginSources = import.meta.glob('../../plugins-src/**/*.{js,vue}', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

it('契约文档声明间距刻度、密度 token 与 Shadow DOM 环境', () => {
  for (const name of [
    '--dp-space-1',
    '--dp-space-2',
    '--dp-space-3',
    '--dp-space-4',
    '--dp-space-5',
    '--dp-space-6',
  ]) {
    expect(pluginApiDoc).toContain(name)
  }
  for (const token of [
    '--md-filled-button-container-height',
    '--md-outlined-button-container-height',
    '--md-text-button-container-height',
    '--md-outlined-text-field-top-space',
    '--md-outlined-text-field-bottom-space',
    '--md-icon-button-state-layer-height',
    '--md-icon-button-state-layer-width',
    '--md-icon-button-icon-size',
    '--md-filter-chip-container-height',
  ]) {
    expect(pluginApiDoc, token).toContain(token)
  }
  expect(pluginApiDoc).toContain('32px')
  expect(pluginApiDoc).toContain('Shadow DOM')
})

it('插件源码禁止自行引入 MWC', () => {
  for (const [path, source] of Object.entries(pluginSources)) {
    expect(source, path).not.toContain('@material/web')
  }
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/components/ui/m3/register.test.ts`
Expected: 新用例"契约文档…" FAIL（文档缺 `--dp-space-*` 等）；"插件源码…" PASS（现有源码本就没有该字符串——它防回归，不是驱动实现）；既有 4 用例 PASS

- [ ] **Step 3: Edit `docs/plugin-api.md`**

三处修改（精确文案）：

1. token 章节里 "`--dp-font-*` 是 M3 排版角色的兼容别名，建议新代码直接用 `--md-sys-typescale-*`（见下）。" 一句改为：
   > `--dp-font-*` 是 M3 排版角色的**稳定别名**，新代码请用 `--dp-font-*`；`--md-sys-typescale-*` 可读但数值随宿主排版调整，不是稳定契约（见下）。
2. 字号别名表格之后新增间距刻度小节（对齐 `src/styles/tokens.css` 的值）：
   > 间距刻度（6 个；4dp 基线网格，2026-12 新增）：`--dp-space-1: 4px`、`--dp-space-2: 8px`、`--dp-space-3: 12px`、`--dp-space-4: 16px`、`--dp-space-5: 24px`、`--dp-space-6: 32px`。
3. "Host UI Kit v1" 章节末尾（示例代码之后）追加两段：
   > **运行环境**：插件卡片挂在宿主创建的 **Shadow DOM** 里——CSS 变量（含上列 token）可穿透 shadow 边界继承，插件样式只作用于自己的卡片（选择器不穿透）；MWC 标签在卡片内直接书写即可。
   > **密度与版本**：宿主对 `--md-filled-button-container-height`、`--md-outlined-button-container-height`、`--md-text-button-container-height`（均 32px）、`--md-outlined-text-field-top-space`、`--md-outlined-text-field-bottom-space`（均 4px）、`--md-icon-button-state-layer-height`、`--md-icon-button-state-layer-width`（均 28px）、`--md-icon-button-icon-size`（16px）、`--md-filter-chip-container-height`（28px）提供紧凑密度，这些值是稳定契约；switch/slider/select/list 等未覆盖的组件按 M3 默认尺寸渲染。组件与 token 清单变更必须升 `engines.pet` 的 minor；宿主按发布纪律执行，不做运行时机器校验。

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/components/ui/m3/register.test.ts`
Expected: PASS（6 passed）

- [ ] **Step 5: Commit**

```bash
git add docs/plugin-api.md src/components/ui/m3/register.test.ts
git commit -m "docs(plugin): 契约补齐间距/密度/运行环境条款并守门"
```

---

### Task 2: stopwatch 迁移

**Files:**
- Modify: `plugins-src/stopwatch/App.vue:45-53`（按钮）、`plugins-src/stopwatch/Countdown.vue:60-72`（按钮）、`plugins-src/stopwatch/index.js`（STYLE 删 `.tm-btn` 系）
- Test: `plugins-src/stopwatch/app.test.js`（新建）

**Interfaces:**
- Consumes: Task 1 的契约文档（映射依据）。
- Produces: 无（叶子任务）；部署后的 `plugins/com.desktoppet.stopwatch/index.js`。

- [ ] **Step 1: Write the failing test**

新建 `plugins-src/stopwatch/app.test.js`：

```js
import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import App from './App.vue'
import Countdown from './Countdown.vue'

const ctxStub = {
  services: {
    storage: { get: async () => undefined, set: async () => {} },
    notify: async () => true,
  },
}

it('秒表按钮使用 MWC 组件', async () => {
  const html = await renderToString(createSSRApp({ render: () => h(App, { ctx: ctxStub }) }))
  expect(html).toContain('<md-filled-button')
  expect(html).toContain('<md-outlined-button')
  expect(html).not.toContain('class="tm-btn"')
})

it('倒计时按钮使用 MWC 组件且保留手搓数字输入', async () => {
  const html = await renderToString(createSSRApp({ render: () => h(Countdown, { ctx: ctxStub }) }))
  expect(html).toContain('<md-filled-button')
  expect(html).toContain('<md-outlined-button')
  expect(html).toContain('class="tm-field"')
  expect(html).not.toContain('class="tm-btn')
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run plugins-src/stopwatch/app.test.js`
Expected: 两个用例 FAIL（仍是原生 `<button class="tm-btn">`）

- [ ] **Step 3: Migrate**

- `App.vue`：开始/暂停按钮 → `<md-filled-button type="button" @click="start/stop">`（v-if/v-else 结构保留）；重置 → `<md-outlined-button type="button" :disabled="elapsed === 0" @click="reset">`。
- `Countdown.vue`：toggle 按钮 → `<md-filled-button type="button" @click="toggle">`（label 逻辑不变）；重置 → `<md-outlined-button type="button" :disabled="state.remainingMs === state.durationMs" @click="reset">`；`.tm-field` 输入不动。
- `index.js` STYLE：删除 `.tm-btn`、`.tm-btn.secondary`、`.tm-btn:disabled` 三条规则（`.tm-actions` 的 `gap: 8px` 保留）；注释补一句"按钮用宿主 UI Kit 的 MWC 组件（见 docs/plugin-api.md）"。

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run plugins-src/stopwatch`
Expected: PASS（app.test 2 + 既有 time/manifest/countdown-state 测试）

- [ ] **Step 5: Rebuild and deploy**

```bash
cd plugins-src/stopwatch && pnpm exec vite build
cp dist/index.js ../../plugins/com.desktoppet.stopwatch/index.js
cmp dist/index.js ../../plugins/com.desktoppet.stopwatch/index.js
```
Expected: build 成功、cmp 无输出（一致）

- [ ] **Step 6: Commit**

```bash
git add plugins-src/stopwatch plugins/com.desktoppet.stopwatch/index.js
git commit -m "feat(plugin-stopwatch): 按钮迁移到宿主 UI Kit MWC 组件"
```

---

### Task 3: weather 身份归位与迁移

**Files:**
- Modify: `plugins-src/weather/manifest.json:2`（id）、`plugins-src/weather/App.vue`（控件）、`plugins-src/weather/index.js`（STYLE）
- Test: `plugins-src/weather/manifest.test.js`（新建）
- Deploy: `plugins/com.desktoppet.weather/{index.js,manifest.json}`（覆盖旧手写版）

**Interfaces:**
- Consumes: Task 1 契约；`M3_UI_TAGS` 的 `md-icon-button`/`md-outlined-text-field`/`md-filled-button`/`md-text-button`。
- Produces: `com.desktoppet.weather`（id 归位）的已安装副本；`plugins/com.desktoppet.weather` 不再是旧手写实现。

- [ ] **Step 1: Write the failing test**

新建 `plugins-src/weather/manifest.test.js`：

```js
import { expect, it } from 'vitest'
import manifest from './manifest.json'

it('weather 身份归位：id 与 cardId 保持用户布局兼容', () => {
  expect(manifest.id).toBe('com.desktoppet.weather')
  expect(manifest.cards.map((c) => c.id)).toEqual(['weather'])
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run plugins-src/weather/manifest.test.js`
Expected: FAIL（现 id 为 `com.desktoppet.weather-vue`）

- [ ] **Step 3: Fix manifest and migrate controls**

- `manifest.json`: `"id": "com.desktoppet.weather-vue"` → `"id": "com.desktoppet.weather"`。
- `App.vue` 编辑态（`wx-form`，142-153 行）：
  - `<input class="wx-input">` → `<md-outlined-text-field aria-label="城市" :value="draft" @input="draft = $event.target.value" @keydown.enter="submitCity"></md-outlined-text-field>`（placeholder 属性保留原值）
  - 确定 → `<md-filled-button type="button" :disabled="busy" @click="submitCity">确定</md-filled-button>`
  - 取消 → `<md-text-button type="button" :disabled="busy" @click="editing = false">取消</md-text-button>`
- `App.vue` 展示态：`.wx-refresh` button → `<md-icon-button class="wx-refresh" :class="{ 'wx-spin': busy }" aria-label="刷新" :disabled="busy" @click="refresh">`（内部 svg 原样保留在默认 slot）
- `index.js` STYLE：删除 `.wx-input`、`.wx-input::placeholder`、`.wx-btn`、`.wx-btn:disabled`；`.wx-refresh` 规则去掉 `border/padding/background` 声明（MWC 自带外观），保留 margin/颜色/spin 动画。

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run plugins-src/weather`
Expected: PASS（manifest.test 1 + 既有 weather.test）

- [ ] **Step 5: Rebuild and deploy（覆盖旧手写版）**

```bash
cd plugins-src/weather && pnpm exec vite build
cp dist/index.js ../../plugins/com.desktoppet.weather/index.js
cp dist/manifest.json ../../plugins/com.desktoppet.weather/manifest.json
cmp dist/index.js ../../plugins/com.desktoppet.weather/index.js
```
Expected: build 成功、cmp 一致；`plugins/com.desktoppet.weather/manifest.json` 的 id 为 `com.desktoppet.weather`

- [ ] **Step 6: Commit**

```bash
git add plugins-src/weather plugins/com.desktoppet.weather
git commit -m "feat(plugin-weather): Vue 版归位 com.desktoppet.weather 并迁移 MWC 控件"
```

---

### Task 4: chat 迁移

**Files:**
- Modify: `plugins-src/chat/ComposeBox.vue`、`plugins-src/chat/SidebarPanel.vue`、`plugins-src/chat/AssistantPanel.vue`、`plugins-src/chat/index.js`（STYLE）
- Test: `plugins-src/chat/ComposeBox.test.js`
- Deploy: `plugins/com.desktoppet.chat/index.js`

**Interfaces:**
- Consumes: Task 1 契约（aria-label、menu-positioning、change 读 value）。
- Produces: 无（叶子任务）。

- [ ] **Step 1: Update the test first（先改期望，看它失败）**

`ComposeBox.test.js` 修改（其余 stub 不动）：

```js
function selectsOf(html) {
  return [...html.matchAll(/<md-outlined-select[^>]*>/g)].map((match) => match[0])
}

it('没有模型时第一个下拉显示宿主给的原因', async () => {
  const html = await render(chatStub({ modelsError: '模型不可用：用户关闭了插件调用模型' }))
  expect(html).toContain('用户关闭了插件调用模型')
  expect(selectsOf(html)).toHaveLength(3)
  expect(html).toContain('menu-positioning="fixed"')
})

it('三个下拉带 aria-label，诗酱时后两个禁用', async () => {
  const html = await render(
    chatStub({
      currentModel: () => ({ id: 's', capabilities: { thinking: [], context: false } }),
    })
  )
  const [model, thinking, context] = selectsOf(html)
  expect(model).toContain('aria-label="模型"')
  expect(thinking).toContain('aria-label="思考"')
  expect(context).toContain('aria-label="上下文"')
  expect(model).not.toContain('disabled')
  expect(thinking).toContain('disabled')
  expect(context).toContain('disabled')
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run plugins-src/chat/ComposeBox.test.js`
Expected: FAIL（模板还是原生 `<select class="chat-llm-select">`，匹配不到 `md-outlined-select`）

- [ ] **Step 3: Migrate（逐组件精确映射）**

`ComposeBox.vue`：
- 三个 `<select class="chat-llm-select">` → `<md-outlined-select menu-positioning="fixed" aria-label="模型|思考|上下文" :value="..." :disabled="..." @change="...">`，`<option>` → `<md-select-option :value="...">`（选项文案放 `<div slot="headline">` 里）；事件读值逻辑不变（`$event.target.value`）
- `.chat-plus` button → `<md-icon-button aria-label="添加图片" title="添加图片" ...>`（`+` 文本保留为 slot 内容）
- `.chat-btn` 发送/停止 → `<md-filled-button type="button" ...>{{ chat.busy ? '停止' : '发送' }}</md-filled-button>`
- `.chat-input` textarea、`.chat-attach-del`、`.chat-thumb` 不动

`SidebarPanel.vue`：
- `.chat-side-close`（×）→ `<md-icon-button aria-label="收起">`
- `.chat-new`（+ 新对话）→ `<md-outlined-button type="button" ...>`
- `.chat-assistant-new`（+ 新助理）→ `<md-text-button type="button" ...>`
- `.chat-assistant-btn`/`.chat-assistant-item`/`.chat-side-item-del`/`.chat-rename`/`.chat-side-item` 不动

`AssistantPanel.vue`：
- `.chat-assistant-card-close` → `<md-icon-button aria-label="关闭">`
- `.chat-assistant-edit` → `<md-text-button>`；`.chat-assistant-upload` → `<md-text-button>`
- 保存（`.chat-btn.is-wide`）→ `<md-filled-button type="button" @click="save()">保存</md-filled-button>`；取消（`.chat-side-close`）→ `<md-text-button>`
- `.chat-new`（+ 新助理）→ `<md-outlined-button>`
- 遮罩、`.chat-side-item-del`、`.chat-rename`、`.chat-prompt` 不动

`index.js` STYLE：删除已迁移控件的规则——`.chat-llm-select`、`.chat-llm-select:disabled`、`.chat-plus`、`.chat-plus:disabled`、`.chat-btn`、`.chat-btn:disabled`、`.chat-btn.is-wide`、`.chat-side-close`、`.chat-new`、`.chat-assistant-new`、`.chat-assistant-card-close`、`.chat-assistant-edit`、`.chat-assistant-upload`；保留 Global Constraints 例外清单里列出的全部样式。

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run plugins-src/chat`
Expected: PASS（ComposeBox.test 2 + 既有 chat-core/useChat/assistants 测试）

- [ ] **Step 5: Rebuild and deploy**

```bash
cd plugins-src/chat && pnpm exec vite build
cp dist/index.js ../../plugins/com.desktoppet.chat/index.js
cmp dist/index.js ../../plugins/com.desktoppet.chat/index.js
```
Expected: build 成功、cmp 一致

- [ ] **Step 6: Commit**

```bash
git add plugins-src/chat plugins/com.desktoppet.chat/index.js
git commit -m "feat(plugin-chat): 下拉/按钮迁移到宿主 UI Kit MWC 组件"
```

---

### Task 5: 模板示范与 notes-vue 文档

**Files:**
- Modify: `plugins-src/_template/App.vue`、`plugins-src/_template/index.js`、`docs/plugin-guide.md`
- Test: 无新文件（守门 = 既有 `src/services/plugin-docs.test.ts`，当前红）

**Interfaces:**
- Consumes: Task 1 契约文档章节。
- Produces: `plugin-docs.test.ts` 转绿（全量回归前提）。

- [ ] **Step 1: Verify the failing gate**

Run: `pnpm vitest run src/services/plugin-docs.test.ts`
Expected: FAIL，缺失 id 为 `com.desktoppet.notes-vue`

- [ ] **Step 2: Write the docs entry**

`docs/plugin-guide.md` 的插件列表（`- [\`plugins/com.desktoppet.weather/index.js\`]...` 所在清单）中、notes 条目附近加一行：

> - [`plugins/com.desktoppet.notes-vue/index.js`](../plugins/com.desktoppet.notes-vue/index.js)：随手记（Vue 重写版），示范 `ctx.services.storage` 实例存储与防抖落盘。

（其余已列插件不动；不建子目录——守门只扫 `docs/*.md` 顶层。）

- [ ] **Step 3: Update the template**

`plugins-src/_template/App.vue`：`<button class="tpl-btn">` → `<md-filled-button type="button" @click="count++">点了 {{ count }} 次</md-filled-button>`；`index.js` 的 STYLE 注释补一句"控件用宿主 UI Kit 的 MWC 标签，清单见 docs/plugin-api.md 的 Host UI Kit v1"，`.tpl-btn` 样式删除（模板无对应类则跳过删除）。

- [ ] **Step 4: Verify the gate passes**

Run: `pnpm vitest run src/services/plugin-docs.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add plugins-src docs/plugin-guide.md
git commit -m "docs(plugin): 模板示范 MWC 控件，补 notes-vue 文档条目"
```

---

### Task 6: 全量回归与手动冒烟

**Files:**
- 无代码改动（验证任务）

- [ ] **Step 1: 全量测试**

Run: `pnpm test`
Expected: 全绿（plugin-docs.test.ts 已转绿，无既有失败残留）

- [ ] **Step 2: 构建**

Run: `pnpm build`
Expected: 成功（chunk >500kB 警告为既有）

- [ ] **Step 3: Tauri 手动冒烟**（1420 端口被占用时先关闭旧进程）

核对清单：
1. 秒表/倒计时卡：MWC 按钮在 2×2 小卡不溢出，主次层级（filled/outlined）清晰
2. 天气卡（注意是替换后的 Vue 版）：编辑态 text-field + 主/次按钮可用；刷新 icon-button 自转动画保留；切城市后数据正常
3. chat 展开窗口：三个下拉（模型/思考/上下文）弹层不被裁切、选择生效；发送/停止 filled 按钮状态正确；侧栏与助理管理的新按钮可用
4. 明暗两主题 + 切换主题：三个插件颜色全部随动（无残留硬编码色）
5. notes 卡：与迁移前一致（本轮未动）
6. `docs/plugin-api.md` 契约章节与实际渲染一致（组件、密度、间距值）

无代码提交。
