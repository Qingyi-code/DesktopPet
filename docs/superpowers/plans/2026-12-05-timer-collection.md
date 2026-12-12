# 计时器集合插件 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `plugins-src/stopwatch` 从单张秒表卡改造成提供独立倒计时卡与秒表卡的计时器集合，两张卡都只有 2×2，倒计时支持自定义时长与到点系统通知。

**Architecture:** 继续用 Vue 3 `<script setup>` 与 Vite lib 单文件构建；`index.js` 保留 Shadow DOM 挂载范式，抽共享挂载函数注册两张卡。倒计时用 `Date.now()` deadline + 31ms 轮询，纯逻辑放 `time.js` 供 vitest 覆盖，UI 交互靠构建与手动冒烟验证。

**Tech Stack:** Vue 3、Vite lib（rolldown 单文件 ESM）、vitest、宿主插件 API（`ctx.services.storage` / `ctx.services.notify`）。

**Spec:** `docs/superpowers/specs/2026-12-05-timer-collection-design.md`

## Global Constraints

- 插件 id 固定为 `com.desktoppet.stopwatch`，不改名；显示名改为 `计时器`。
- 卡片 id 固定为 `countdown` 与 `stopwatch`；每张卡只有一个档位 `{ id: "small", w: 2, h: 2, label: "小" }`，`defaultSize` 为 `small`。不能保留 3×3。
- 倒计时默认 5 分钟；可编辑整数范围 1–99；非整数、非数字、缺失值回落到 5；0 钳到 1，100 钳到 99。
- 倒计时归零只调用一次 `ctx.services.notify({ title: '倒计时结束', body: '…' })`；Promise 失败用 `.catch(() => undefined)` 吞掉；不调用 `pet.say`，不在卡内弹提示。通知正文不超过 500 字符（本项目固定短文案不会超）。
- 时长按实例存 `ctx.services.storage` 的 `durationMinutes`；不保存运行态、不跨重启恢复。
- 计时器必须在 `onBeforeUnmount` 清理；`activate` 里不挂定时器。
- 构建产物必须是单文件 ESM：`dist/` 除 `manifest.json` 外只有一个 `index.js`，不得有 sibling chunk 或单独 CSS 文件。
- 仓库工作区已有无关改动；所有提交命令必须只 `git add` 本计划点名的文件，不用 `git add -A`。
- 插件文档测试 `src/services/plugin-docs.test.ts` 在改动前已因 `com.desktoppet.notes-vue` 未被顶层文档提到而失败；本计划只保证不新增失败，不负责修好那条既有失败。

## Review Focus

- 时长输入被清空或填了非数字 → 回落 5 分钟，而不是 `NaN` 或 0。Task 1 的单测 `clampDurationMinutes('')` / `'10'` / `undefined` / `null`。
- 时长填 0 或 100 → 钳到 1 或 99，且 UI 输入框回写钳制后的值。Task 1 单测 + Task 4 输入回写步骤 + Task 5 冒烟。
- 倒计时归零 → 系统通知出现且只出现一次；暂停、重置、重新开始不重复发旧通知。Task 4 的 `finished` 守卫 + Task 5 冒烟。
- 暂停后继续 → 从暂停值继续，不跳回完整时长；运行中禁止改时长，改动时长即重置。Task 5 冒烟。
- 两张卡同面板共存且互不干扰；添加抽屉不再出现 3×3 档位。Task 2 manifest 单测 + Task 5 冒烟。

---

### Task 1: 倒计时纯函数与单测

**Files:**
- Modify: `plugins-src/stopwatch/time.js`
- Modify: `plugins-src/stopwatch/time.test.js`

**Interfaces:**
- Consumes: 无。
- Produces: `formatCountdown(ms: number): string` —— 毫秒转 `MM:SS`，负数按 0，小数向下取整，分钟超过两位继续进位；`clampDurationMinutes(value: unknown): number` —— 仅接受有限整数，范围钳到 1–99，其他值回落到 5。

- [ ] **Step 1: 在 `time.test.js` 追加失败用例**

保留现有 `formatElapsed` 测试，把 import 改成：

```js
import { clampDurationMinutes, formatCountdown, formatElapsed } from './time.js'
```

追加：

```js
describe('formatCountdown', () => {
  it('补零成 MM:SS，负数按 0，小数向下取整', () => {
    expect(formatCountdown(0)).toBe('00:00')
    expect(formatCountdown(61050)).toBe('01:01')
    expect(formatCountdown(-5)).toBe('00:00')
    expect(formatCountdown(999.9)).toBe('00:00')
  })

  it('分钟超过两位时继续进位，不截断', () => {
    expect(formatCountdown(100 * 60 * 1000)).toBe('100:00')
  })
})

describe('clampDurationMinutes', () => {
  it('合法整数钳到 1-99', () => {
    expect(clampDurationMinutes(1)).toBe(1)
    expect(clampDurationMinutes(0)).toBe(1)
    expect(clampDurationMinutes(-3)).toBe(1)
    expect(clampDurationMinutes(99)).toBe(99)
    expect(clampDurationMinutes(100)).toBe(99)
  })

  it('非整数、非数字、缺失值回落到 5', () => {
    expect(clampDurationMinutes(5.5)).toBe(5)
    expect(clampDurationMinutes('10')).toBe(5)
    expect(clampDurationMinutes('')).toBe(5)
    expect(clampDurationMinutes(undefined)).toBe(5)
    expect(clampDurationMinutes(null)).toBe(5)
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run plugins-src/stopwatch/time.test.js`
Expected: FAIL，报 `No "formatCountdown" export is defined on the "time.js" mock` 或等价的导出缺失错误。

- [ ] **Step 3: 在 `time.js` 实现两个导出**

`formatCountdown` 用 `Math.max(0, Math.floor(ms))` 算总秒数，再拆分钟与秒，各自 `padStart(2, '0')`。`clampDurationMinutes` 只在 `typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value)` 时返回 `Math.min(99, Math.max(1, value))`，否则返回 `5`。不要改动 `formatElapsed`。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run plugins-src/stopwatch/time.test.js`
Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add plugins-src/stopwatch/time.js plugins-src/stopwatch/time.test.js
git commit -m "feat(stopwatch): add countdown time helpers"
```

### Task 2: Manifest 改为两张 2×2 卡

**Files:**
- Modify: `plugins-src/stopwatch/manifest.json`
- Create: `plugins-src/stopwatch/manifest.test.js`
- Modify: `docs/plugin-guide.md`

**Interfaces:**
- Consumes: 无。
- Produces: manifest 声明 `cards: ['countdown', 'stopwatch']`，每卡仅 `small` 2×2；顶层文档出现一次 `com.desktoppet.stopwatch`。

- [ ] **Step 1: 写失败的 manifest 单测**

创建 `plugins-src/stopwatch/manifest.test.js`：

```js
import { describe, expect, it } from 'vitest'
import manifest from './manifest.json'

describe('计时器集合 manifest', () => {
  it('提供两张卡，且每张只有 2×2 档位', () => {
    expect(manifest.id).toBe('com.desktoppet.stopwatch')
    expect(manifest.contributes.cards.map((card) => card.id).sort()).toEqual([
      'countdown',
      'stopwatch',
    ])
    for (const card of manifest.contributes.cards) {
      expect(card.defaultSize).toBe('small')
      expect(card.sizes).toEqual([{ id: 'small', w: 2, h: 2, label: '小' }])
    }
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run plugins-src/stopwatch/manifest.test.js`
Expected: FAIL，实际只有一张 `stopwatch` 卡且有两个档位。

- [ ] **Step 3: 改写 `manifest.json`**

内容逐字使用：

```json
{
  "id": "com.desktoppet.stopwatch",
  "name": "计时器",
  "version": "0.1.0",
  "main": "index.js",
  "engines": { "pet": "^1.0.0" },
  "contributes": {
    "cards": [
      {
        "id": "countdown",
        "title": "倒计时",
        "defaultSize": "small",
        "sizes": [
          { "id": "small", "w": 2, "h": 2, "label": "小" }
        ]
      },
      {
        "id": "stopwatch",
        "title": "秒表",
        "defaultSize": "small",
        "sizes": [
          { "id": "small", "w": 2, "h": 2, "label": "小" }
        ]
      }
    ]
  }
}
```

- [ ] **Step 4: 在 `docs/plugin-guide.md` 补一次插件 id**

在卡片声明小节附近加一句：`仓库内的 com.desktoppet.stopwatch 插件提供倒计时与秒表两张 2×2 卡片。`。不要改动其他文档内容。

- [ ] **Step 5: 运行测试确认通过**

Run: `npx vitest run plugins-src/stopwatch/manifest.test.js`
Expected: PASS。

- [ ] **Step 6: Commit**

```bash
git add plugins-src/stopwatch/manifest.json plugins-src/stopwatch/manifest.test.js docs/plugin-guide.md
git commit -m "feat(stopwatch): declare countdown and stopwatch cards"
```

### Task 3: 双卡挂载入口与共享样式

**Files:**
- Modify: `plugins-src/stopwatch/index.js`
- Modify: `plugins-src/stopwatch/App.vue`
- Create: `plugins-src/stopwatch/Countdown.vue`（占位）

**Interfaces:**
- Consumes: `App.vue` 现有 `formatElapsed` 与秒表逻辑。
- Produces: `activate(ctx)` 注册 `'stopwatch'` 与 `'countdown'`；共享 `mountCard(Component)` 返回 `{ mount(el, ctx) }`；两个组件都接收必填 `ctx` prop；`Countdown.vue` 暂为只渲染 `<div class="tm"></div>` 的占位组件。

- [ ] **Step 1: 创建 `Countdown.vue` 占位**

```vue
<script setup>
defineProps({ ctx: { type: Object, required: true } })
</script>

<template>
  <div class="tm"></div>
</template>
```

- [ ] **Step 2: 改写 `index.js`**

用统一 `STYLE` 替换现有 `.sw-*` 样式，声明这些类：`.tm-host`、`.tm`、`.tm-time`、`.tm-duration`、`.tm-field`、`.tm-actions`、`.tm-btn`、`.tm-btn.secondary`、`.tm-btn:disabled`。要求：`height: 100%`、`box-sizing: border-box`、flex 纵向居中、时间用 `font-variant-numeric: tabular-nums`、颜色只用 `--dp-color-*` 与 `--dp-font-sm` 主题变量。

实现 `mountCard(Component)`：每次 mount 创建 `<style>` 与 `<div class="tm-host">`，`el.append(style, host)`，`createApp(Component, { ctx }).mount(host)`，清理函数依次 `app.unmount()`、`style.remove()`、`host.remove()`。`activate(ctx)` 内依次 `ctx.registerCard('stopwatch', mountCard(App))` 与 `ctx.registerCard('countdown', mountCard(Countdown))`。

- [ ] **Step 3: 更新 `App.vue`**

在 `<script setup>` 顶部加 `defineProps({ ctx: { type: Object, required: true } })`（不使用它）；把模板类名 `sw` → `tm`、`sw-time` → `tm-time`、`sw-actions` → `tm-actions`，两个按钮分别用 `tm-btn` 与 `tm-btn secondary`。现有秒表逻辑一字不改。

- [ ] **Step 4: 构建验证**

Run: `npx vite build --config plugins-src/stopwatch/vite.config.js && ls plugins-src/stopwatch/dist`
Expected: 构建成功；`dist/` 里只有 `index.js` 和 `manifest.json`，没有 sibling chunk 或 CSS 文件。

- [ ] **Step 5: Commit**

```bash
git add plugins-src/stopwatch/index.js plugins-src/stopwatch/App.vue plugins-src/stopwatch/Countdown.vue
git commit -m "refactor(stopwatch): mount countdown and stopwatch cards"
```

### Task 4: 实现倒计时卡片

**Files:**
- Modify: `plugins-src/stopwatch/Countdown.vue`

**Interfaces:**
- Consumes: `ctx` prop（Task 3）；`formatCountdown`、`clampDurationMinutes`（Task 1）。
- Produces: 倒计时卡完整交互；常驻 DOM 结构为 `.tm > .tm-duration + .tm-time + .tm-actions`。

- [ ] **Step 1: 实现状态与持久化读取**

`Countdown.vue` 内定义 `DEFAULT_MINUTES = 5`、`durationMinutes = ref(5)`、`remainingMs = ref(300000)`、`running = ref(false)`、`display = computed(() => formatCountdown(remainingMs.value))`、`durationMs = computed(() => durationMinutes.value * 60000)`；内部变量 `deadline = 0`、`timer = 0`、`finished = false`、`hydrated = false`。

`onMounted` 中 `await props.ctx.services.storage.get('durationMinutes').catch(() => undefined)`；仅当 `!hydrated` 时调用 `setDuration(clampDurationMinutes(saved))`，随后 `hydrated = true`。`setDuration(minutes)` 先停表，再赋值 `durationMinutes` 与 `remainingMs`，置 `running = false`、`finished = false`。

- [ ] **Step 2: 实现输入、计时与控制**

输入框用 `:value="durationMinutes"`、`:disabled="running"`、`@change="onDurationChange"`，`type="number"`、`min="1"`、`max="99"`、`step="1"`。`onDurationChange(event)` 把空串当 `undefined`，其余用 `Number(event.target.value)` 后过 `clampDurationMinutes`；调用 `setDuration(next)`，把 `event.target.value` 回写成钳制后的值，并 `props.ctx.services.storage.set('durationMinutes', next).catch(() => undefined)`。用户改动时把 `hydrated` 置 `true`，避免挂载时的异步读取覆盖新值。

`start()`：若已在跑直接返回；若 `remainingMs === 0` 先恢复 `durationMs`；置 `finished = false`、`deadline = Date.now() + remainingMs.value`、`running = true`、`timer = window.setInterval(tick, 31)`。`tick()`：刷新 `remainingMs = Math.max(0, deadline - Date.now())`，为 0 时调 `finish()`。`pause()`：先按当前 deadline 刷新 `remainingMs`，再清 interval、置 `running = false`。`finish()`：加 `if (finished) return` 守卫，置 `finished = true`、停表、`remainingMs = 0`，调用 `props.ctx.services.notify({ title: '倒计时结束', body: `${durationMinutes.value} 分钟倒计时结束` }).catch(() => undefined)`。`reset()` 调 `setDuration(durationMinutes.value)`。

`onBeforeUnmount` 清掉 `timer`。按钮文案：`running ? '暂停' : remainingMs === 0 ? '重新开始' : '开始'`；重置按钮在 `remainingMs === durationMs` 时禁用。

- [ ] **Step 3: 实现模板**

```vue
<template>
  <div class="tm">
    <label class="tm-duration">
      <input class="tm-field" type="number" min="1" max="99" step="1"
             :value="durationMinutes" :disabled="running" @change="onDurationChange" />
      <span>分钟</span>
    </label>
    <div class="tm-time">{{ display }}</div>
    <div class="tm-actions">
      <button class="tm-btn" type="button" @click="toggle">
        {{ running ? '暂停' : remainingMs === 0 ? '重新开始' : '开始' }}
      </button>
      <button class="tm-btn secondary" type="button" :disabled="remainingMs === durationMs" @click="reset">
        重置
      </button>
    </div>
  </div>
</template>
```

`toggle` 在 `running` 时调 `pause()`，否则调 `start()`。

- [ ] **Step 4: 构建验证**

Run: `npx vite build --config plugins-src/stopwatch/vite.config.js`
Expected: 构建成功，`dist/` 仍只有两个文件。

- [ ] **Step 5: Commit**

```bash
git add plugins-src/stopwatch/Countdown.vue
git commit -m "feat(stopwatch): implement custom countdown card"
```

### Task 5: 安装插件并做完整验证

**Files:**
- Create: `plugins/com.desktoppet.stopwatch/index.js`（构建产物）
- Create: `plugins/com.desktoppet.stopwatch/manifest.json`（构建产物）

**Interfaces:**
- Consumes: Task 3/4 产出的 `plugins-src/stopwatch/dist/{index.js,manifest.json}`。
- Produces: 宿主可扫描安装的插件目录；验证结论与冒烟记录。

- [ ] **Step 1: 构建并安装**

Run:

```bash
npx vite build --config plugins-src/stopwatch/vite.config.js \
  && mkdir -p plugins/com.desktoppet.stopwatch \
  && cp plugins-src/stopwatch/dist/index.js plugins-src/stopwatch/dist/manifest.json plugins/com.desktoppet.stopwatch/
```

Expected: 退出码 0。

- [ ] **Step 2: 校验安装产物**

Run:

```bash
ls plugins/com.desktoppet.stopwatch \
  && cmp plugins-src/stopwatch/dist/index.js plugins/com.desktoppet.stopwatch/index.js \
  && cmp plugins-src/stopwatch/dist/manifest.json plugins/com.desktoppet.stopwatch/manifest.json \
  && node -e "const fs=require('fs');const m=JSON.parse(fs.readFileSync('plugins/com.desktoppet.stopwatch/manifest.json','utf8'));if(m.contributes.cards.length!==2)throw Error('cards');if(m.contributes.cards.some(c=>c.sizes.length!==1||c.sizes[0].w!==2||c.sizes[0].h!==2))throw Error('size')"
```

Expected: 目录里只有 `index.js`、`manifest.json`；两个 `cmp` 无输出；Node 校验退出码 0。

- [ ] **Step 3: 跑本插件单测**

Run: `npx vitest run plugins-src/stopwatch/time.test.js plugins-src/stopwatch/manifest.test.js`
Expected: PASS。

- [ ] **Step 4: 跑全量测试并区分已知失败**

Run: `npx vitest run`
Expected: 新增用例全绿；唯一允许残留的失败是改动前已存在的 `src/services/plugin-docs.test.ts > 提到的 com.desktoppet.* 插件都真的存在…`，错误内容为缺少 `com.desktoppet.notes-vue`。若出现其他失败，先修复再继续。

- [ ] **Step 5: 应用构建**

Run: `pnpm build`
Expected: 成功（`vue-tsc --noEmit` 与 `vite build` 均通过）。

- [ ] **Step 6: 手动冒烟**

在桌宠面板逐项确认：

1. 添加抽屉出现“倒计时 2×2”和“秒表 2×2”，两者都没有 3×3 选项。
2. 秒表的开始、暂停、继续、重置与改造前一致，显示仍是 `mm:ss.cc`。
3. 倒计时默认 `05:00`；把时长改为 `1` 并 blur，显示变 `01:00`；改为 `0` 回写 `01`，改为 `100` 回写 `99`。
4. 开始后等几秒暂停，数字停住；点“开始”继续时从暂停值继续，不跳回完整时长；运行中时长输入框禁用。
5. 改成 `1` 分钟等待归零：系统通知“倒计时结束 / 1 分钟倒计时结束”出现且只出现一次；随后点“重新开始”不再补发旧通知。
6. 同时放一张倒计时卡和一张秒表卡，启动其中一个，另一个不受影响；删除正在倒计时的卡后控制台无报错。

- [ ] **Step 7: Commit**

```bash
git add plugins/com.desktoppet.stopwatch
git commit -m "feat(stopwatch): install timer collection plugin build"
```
