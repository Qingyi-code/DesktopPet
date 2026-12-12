# 随手记 Vue 插件实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 `plugins-src/notes/` 新增一个用 Vue 编写的随手记插件，1:1 移植原生版（`plugins/com.desktoppet.notes/`）的行为，并增加顶部居中标题与横线分隔。

**Architecture:** 照抄 `plugins-src/_template` 的工程形态：`index.js` 为宿主入口（注入 Shadow DOM 样式、`createApp(App, { ctx })`），`App.vue` 是唯一组件（通过 `ctx` prop 拿 `services.storage` / `log`），纯逻辑抽到 `notes.js` 供 vitest 测试。构建用 vite lib 模式产出单文件 `dist/index.js`。

**Tech Stack:** Vue 3（`<script setup>`）、Vite lib 构建（rolldown 单文件）、vitest（根目录 `npm test`）。

**Spec:** 本次会话中的设计讨论，要点已固化在下方"全局约束"。参考实现：`plugins/com.desktoppet.notes/index.js`（行为基线）、`plugins-src/weather/`（Vue 插件范式）、`plugins-src/_template/`（脚手架）。

## 全局约束

- 插件 id：`com.desktoppet.notes-vue`；显示名：`随手记 Vue`；卡片 id：`note`。
- 档位：`small` 2×2（"小"）、`medium` 2×3（"中"，`defaultSize`）、`large` 3×3（"大"）。不按档位换版式，代码里不做 `sizeId` 分支。
- `window` 声明照抄原生版：`{ "defaultWidth": 520, "defaultHeight": 420, "minWidth": 320, "minHeight": 260 }`。
- 行为逐行对齐原生版：输入防抖 400ms 落盘；空文本也写入；读取完成前不落盘（`loaded` 门闩）；读回时只回填空 textarea；保存失败显示"未保存"；卸载时 flush 未落盘输入。
- 存储键 `text`，实例级存储 `ctx.services.storage`。
- UI 布局（用户指定）：顶部居中标题"随手记"，标题下方一条横线隔开，横线下方为输入区（textarea 撑满剩余空间）。
- 字号只用宿主四档 token：标题 `var(--dp-font-md)` + `font-weight: 600`；textarea `var(--dp-font-sm)`；状态行 `var(--dp-font-xs)`。不写死 px。
- 颜色只用主题 token：正文/标题 `--dp-color-on-surface`，占位与状态行 `--dp-color-on-surface-variant`（状态行错误时用 `--dp-color-error`），横线用 `--dp-color-outline-variant`。横线是用户明确要求的分隔线，按用户决定执行（不适用"不画 1px 分隔线"的指南条目）。
- 根节点不设 `background` / `border` / `box-shadow`；占位文案 `写点什么`。
- `DEBOUNCE_MS = 400`、`PLACEHOLDER = '写点什么'`，与原生版导出同名常量。
- 构建产物必须单文件 ESM；`vite.config.js` 从 `_template` 原样复制，不修改。

## Review Focus

- 读取未完成时卸载：`loaded` 仍为 false，flush 不得把空串写进 storage 覆盖已存便签 → `notes.test.js` 的 `shouldRestore` 用例 + Task 3 中 flush 逻辑走查。
- 保存失败后用户继续输入：状态行"未保存"应被下一次成功保存清除 → 走查 save 的 then/catch 分支。
- 超长文本 / 快速连续输入：防抖只保留最后一次定时器，无堆积 → 走查 onInput 的 clearTimeout 顺序。
- 横线挤压输入区：小档（2×2，约 190×190）下标题+横线+textarea 仍应可见且 textarea 可滚 → 安装后人工核对。
- 构建产物为单文件：`dist/` 中除 `manifest.json` 外只有一个 `index.js`，出现 sibling chunk 即失败 → Task 4 验证步骤。

---

### Task 1: 脚手架（manifest + vite 配置 + 可构建的最小入口）

**Files:**
- Create: `plugins-src/notes/manifest.json`
- Create: `plugins-src/notes/vite.config.js`（从 `plugins-src/_template/vite.config.js` 原样复制）
- Create: `plugins-src/notes/index.js`（临时最小版：注入一个空样式 + 挂载占位 App）
- Create: `plugins-src/notes/App.vue`（临时占位：只渲染一个空 div）

**Interfaces:**
- Produces: 可构建的插件目录。Task 3 修改 `index.js` / `App.vue`，Task 2/3 的 `notes.js` / `notes.test.js` 落在此目录。manifest 字段值见"全局约束"，逐字使用。

- [ ] **Step 1: 写 `manifest.json`**

```json
{
  "id": "com.desktoppet.notes-vue",
  "name": "随手记 Vue",
  "version": "0.1.0",
  "main": "index.js",
  "engines": { "pet": "^1.0.0" },
  "contributes": {
    "cards": [
      {
        "id": "note",
        "title": "随手记 Vue",
        "defaultSize": "medium",
        "sizes": [
          { "id": "small", "w": 2, "h": 2, "label": "小" },
          { "id": "medium", "w": 2, "h": 3, "label": "中" },
          { "id": "large", "w": 3, "h": 3, "label": "大" }
        ],
        "window": { "defaultWidth": 520, "defaultHeight": 420, "minWidth": 320, "minHeight": 260 }
      }
    ]
  }
}
```

- [ ] **Step 2: 复制 `vite.config.js`**（`cp plugins-src/_template/vite.config.js plugins-src/notes/vite.config.js`，不改内容）

- [ ] **Step 3: 写最小 `index.js` 与占位 `App.vue`**（结构与 `_template/index.js` 相同：`CARD_ID = 'note'`、`createApp(App, { ctx })`、卸载时 `app.unmount()` + 移除注入节点；App.vue 暂时只渲染 `<div class="nv">占位</div>`，样式常量 `STYLE` 前缀用 `nv-`）

- [ ] **Step 4: 验证构建**

Run: `cd plugins-src/notes && npx vite build`
Expected: 退出码 0；`dist/` 里有 `index.js` 与 `manifest.json`。

- [ ] **Step 5: Commit**

```bash
git add plugins-src/notes/manifest.json plugins-src/notes/vite.config.js plugins-src/notes/index.js plugins-src/notes/App.vue
git commit -m "feat(notes-vue): 脚手架与可构建最小入口"
```

### Task 2: 纯逻辑模块 `notes.js`（TDD）

**Files:**
- Create: `plugins-src/notes/notes.js`
- Test: `plugins-src/notes/notes.test.js`

**Interfaces:**
- Produces: `PLACEHOLDER: string`、`DEBOUNCE_MS: number`、`TITLE: string`（值 `'随手记'`）、`shouldRestore(saved: unknown, current: string): boolean`。Task 3 的 App.vue 从这里 import 全部四个成员。

- [ ] **Step 1: 写失败测试 `notes.test.js`**

```js
import { describe, expect, it } from 'vitest'
import { DEBOUNCE_MS, PLACEHOLDER, shouldRestore, TITLE } from './notes.js'

describe('随手记插件（Vue 版）', () => {
  it('常量与原生版一致', () => {
    expect(PLACEHOLDER).toBe('写点什么')
    expect(DEBOUNCE_MS).toBe(400)
    expect(TITLE).toBe('随手记')
  })

  it('shouldRestore 只在存过非空文本且当前为空时回填', () => {
    expect(shouldRestore('hello', '')).toBe(true)
    expect(shouldRestore('hello', 'draft')).toBe(false)
    expect(shouldRestore('', '')).toBe(false)
    expect(shouldRestore(undefined, '')).toBe(false)
    expect(shouldRestore(null, '')).toBe(false)
    expect(shouldRestore(123, '')).toBe(false)
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run plugins-src/notes/notes.test.js`
Expected: FAIL（`notes.js` 不存在）。

- [ ] **Step 3: 实现 `notes.js`**（导出 `TITLE`、`PLACEHOLDER`、`DEBOUNCE_MS`、`shouldRestore`；`shouldRestore` 逻辑与原生版逐字一致：`typeof saved === 'string' && saved !== '' && current === ''`；文件头注释说明这是从 `plugins/com.desktoppet.notes` 移植）

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run plugins-src/notes/notes.test.js`
Expected: PASS（2 个用例全绿）。

- [ ] **Step 5: Commit**

```bash
git add plugins-src/notes/notes.js plugins-src/notes/notes.test.js
git commit -m "feat(notes-vue): 纯逻辑模块与单测"
```

### Task 3: `App.vue` 完整实现 + `index.js` 定稿

**Files:**
- Modify: `plugins-src/notes/App.vue`（替换占位实现）
- Modify: `plugins-src/notes/index.js`（定稿样式与挂载）

**Interfaces:**
- Consumes: `notes.js` 的 `TITLE` / `PLACEHOLDER` / `DEBOUNCE_MS` / `shouldRestore`；prop `ctx`（`ctx.services.storage`、`ctx.log.warn`），与 weather 的 `defineProps({ ctx })` 同形。
- Produces: 卡片最终 UI 与行为。

- [ ] **Step 1: 写 `App.vue`**

结构（template 自上而下）：

```html
<div class="nv">
  <h1 class="nv-title">随手记</h1>   <!-- 居中，下边框做横线 -->
  <textarea class="nv-box" v-model="text" :placeholder="PLACEHOLDER" :spellcheck="false" />
  <p v-if="failed" class="nv-status">未保存</p>
</div>
```

script（`<script setup>`）要点：

- `const text = ref('')`、`const failed = ref(false)`、`const loaded = ref(false)`（门闩不用 ref 也行，用模块内局部 `let`，参照 weather 的 `disposed`）。
- `watch(text)`（或 `@input`）：清掉旧定时器、设 `DEBOUNCE_MS` 新定时器，到点调 `save(text.value)`；**不判空，空串也保存**。
- `save(value)`：`ctx.services.storage.set('text', value).then(() => failed = false).catch((err) => { failed = true; ctx.log.warn('保存便签失败', err) })`。
- `flush()`：清定时器，`if (loaded) save(text.value)`。
- 启动（setup 顶层 `void start()`）：`storage.get('text')` 成功后置 `loaded = true`，且 `shouldRestore(saved, text.value)` 为真才回填 `text.value = saved`；失败也置 `loaded = true` 并 `ctx.log.warn('读取便签失败', err)`。
- `onBeforeUnmount(flush)`。
- `flush` 与 `save` 定义为普通函数，定时器句柄用 `let` 局部变量，参照 weather 的写法。

样式（写在 `index.js` 的 `STYLE` 常量里，与现有插件一致，模板里不写 `<style>`）：

```css
.nv { display: flex; flex-direction: column; height: 100%; box-sizing: border-box; gap: 2px; color: var(--dp-color-on-surface); font-family: inherit; }
.nv-title { margin: 0; padding: 2px 0 6px; font-size: var(--dp-font-md); font-weight: 600; line-height: 1.2; text-align: center; color: var(--dp-color-on-surface); border-bottom: 1px solid var(--dp-color-outline-variant); }
.nv-box { flex: 1; width: 100%; min-height: 0; resize: none; border: 0; outline: none; background: transparent; color: var(--dp-color-on-surface); font: inherit; font-size: var(--dp-font-sm); padding: 4px; line-height: 1.5; }
.nv-box::placeholder { color: var(--dp-color-on-surface-variant); }
.nv-status { margin: 0; min-height: 12px; font-size: var(--dp-font-xs); text-align: right; color: var(--dp-color-error); }
```

- [ ] **Step 2: 定稿 `index.js`**（`STYLE` 换成上面内容；`CARD_ID = 'note'`；`activate` 里 `registerCard('note', card)` 并 `ctx.log.info('随手记 Vue 已激活')`）

- [ ] **Step 3: 验证**

Run: `npx vitest run plugins-src/notes/notes.test.js && cd plugins-src/notes && npx vite build`
Expected: 测试 PASS，构建退出码 0。

- [ ] **Step 4: Commit**

```bash
git add plugins-src/notes/App.vue plugins-src/notes/index.js
git commit -m "feat(notes-vue): 卡片 UI 与存取行为"
```

### Task 4: 构建产物落到 `plugins/` 并人工验证

**Files:**
- Create: `plugins/com.desktoppet.notes-vue/index.js`（从 `plugins-src/notes/dist/` 复制）
- Create: `plugins/com.desktoppet.notes-vue/manifest.json`（同上）

**Interfaces:**
- Consumes: Task 3 产出的 `plugins-src/notes/dist/{index.js,manifest.json}`。
- Produces: 可被宿主加载的已安装插件目录，与 `plugins/com.desktoppet.weather` 等并列。

- [ ] **Step 1: 复制产物**

```bash
mkdir -p plugins/com.desktoppet.notes-vue
cp plugins-src/notes/dist/index.js plugins-src/notes/dist/manifest.json plugins/com.desktoppet.notes-vue/
```

- [ ] **Step 2: 验证产物形态**

Run: `ls plugins/com.desktoppet.notes-vue`
Expected: 只有 `index.js` 与 `manifest.json` 两个文件；`wc -c plugins/com.desktoppet.notes-vue/index.js` 确认非空。若 dist 出现了第二个 js（sibling chunk），回到 Task 3 检查 vite 配置是否被改动。

- [ ] **Step 3: 人工验证（需要用户在应用里操作）**

启动应用后：设置 → 插件 → 从目录安装/或直接重启让扫描发现"随手记 Vue"；添加卡片分别试 2×2 / 2×3 / 3×3 三档。核对清单：标题"随手记"居中且横线在下；输入停顿 400ms 后重启面板内容还在；删光内容重启后为空（不回填旧文）；2×2 下标题、横线、输入区三者不互相挤压；拖出独立窗口可用。

- [ ] **Step 4: Commit**

```bash
git add plugins/com.desktoppet.notes-vue/
git commit -m "feat(notes-vue): 构建产物入 plugins 目录"
```
