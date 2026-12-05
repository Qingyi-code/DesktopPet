# 设置窗口布局规范化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用 `DpSection`/`DpRow` 两个布局组件与一组 `dp-*` 控件类统一设置窗口的 6 个 pane，消除四处复制的行样式与 ThemePane 的偏离样式。

**Architecture:** 新建 `src/components/ui/` 下两个无状态布局组件；controls.css 增补全局控件类；6 个 pane 逐个迁移到组件与全局类，只动模板与样式，不动脚本逻辑。组件测试用 `vue/server-renderer` 的 `renderToString`（vitest node 环境，无新依赖）。

**Tech Stack:** Vue 3.5（`<script setup>`）+ scoped CSS + vitest（`vue/server-renderer`）。

**Spec:** `docs/superpowers/specs/2026-12-05-settings-ui-components-design.md`

## Global Constraints

- 不新增任何依赖；组件测试只用 `vue/server-renderer` 的 `renderToString` + `h`。
- 不改任何设置写入/事件处理逻辑；模板里的 `@update`/`@change`/`@click` handler 原样保留。
- 所有 `data-testid` 必须保留：`settings-tab-*`、`settings-pane-*`、`pet-scale`、`idle-min`、`idle-max`、`plugin-*`、`install-plugin`。
- 颜色/圆角一律走现有 token 并带 fallback（如 `var(--dp-shape-radius-sm, 8px)`），不写裸色值（fallback 除外）。
- `SettingsPage.vue` 不改；pane 标题仍是它的 h2，块标题用 `DpSection` 的 h3。
- 每个任务结束时 `pnpm test` 全绿、`pnpm build` 通过。

## Review Focus

- 无 `hint`/`actions` slot 时不渲染空容器（避免多余间距）→ Task 1 的组件测试钉住。
- 迁移丢失 `data-testid` → Task 3–6 每个迁移任务的验证步骤含 grep 断言，Task 7 汇总复查。
- 新控件类写死颜色导致深/浅主题下不可读 → Task 2 的 grep 步骤断言新增类中无 `var(--)` 之外的裸色值；Task 7 手测两种主题。
- 迁移顺手改了行为（handler、条件渲染）→ 每个迁移任务的验证步骤含 `pnpm test`（覆盖 `useSettings.test.ts`）与 `pnpm build`（vue-tsc 钉住模板类型）。
- ThemePane `notice` 死文案 → Task 6 恢复渲染并在手测清单里确认提示可见。

---

### Task 1: `DpSection` 与 `DpRow` 组件

**Files:**
- Create: `src/components/ui/DpSection.vue`
- Create: `src/components/ui/DpRow.vue`
- Test: `src/components/ui/DpSection.test.ts`
- Test: `src/components/ui/DpRow.test.ts`

**Interfaces:**
- Produces: `DpSection`，props `{ title: string }`，slots `actions`（标题行右侧）/ `default`；根元素类 `dp-section`，标题行 `dp-section-head`，标题 `dp-section-title`（h3），actions 容器 `dp-section-actions`，内容容器 `dp-section-body`。
- Produces: `DpRow`，props `{ label: string }`，slots `default`（控件，横向可换行）/ `hint`；根元素类 `dp-row`，标签 `dp-row-label`（`flex: 0 0 76px`），控件容器 `dp-row-field`，hint 包一层全局类 `dp-hint`。

- [ ] **Step 1: 写两个组件的失败测试**

`src/components/ui/DpSection.test.ts`：

```ts
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import DpSection from './DpSection.vue'

describe('DpSection', () => {
  it('把标题渲染进 h3', async () => {
    const html = await renderToString(h(DpSection, { title: '主题库' }, () => '内容'))
    expect(html).toContain('<h3')
    expect(html).toContain('主题库')
  })

  it('渲染默认 slot 内容', async () => {
    const html = await renderToString(h(DpSection, { title: 't' }, () => '正文'))
    expect(html).toContain('正文')
  })

  it('有 actions slot 时渲染 dp-section-actions', async () => {
    const html = await renderToString(
      h(DpSection, { title: 't' }, { default: () => '正文', actions: () => '按钮' })
    )
    expect(html).toContain('dp-section-actions')
    expect(html).toContain('按钮')
  })

  it('没有 actions slot 时不渲染空容器', async () => {
    const html = await renderToString(h(DpSection, { title: 't' }, () => '正文'))
    expect(html).not.toContain('dp-section-actions')
  })
})
```

`src/components/ui/DpRow.test.ts`：

```ts
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import DpRow from './DpRow.vue'

describe('DpRow', () => {
  it('渲染标签与控件', async () => {
    const html = await renderToString(h(DpRow, { label: '缩放' }, () => '<input/>'))
    expect(html).toContain('缩放')
    expect(html).toContain('dp-row-label')
    expect(html).toContain('dp-row-field')
    expect(html).toContain('<input')
  })

  it('有 hint slot 时用 dp-hint 包裹', async () => {
    const html = await renderToString(
      h(DpRow, { label: '缩放' }, { default: () => 'x', hint: () => '0.5× – 2×' })
    )
    expect(html).toContain('dp-hint')
    expect(html).toContain('0.5× – 2×')
  })

  it('没有 hint slot 时不渲染空 hint 元素', async () => {
    const html = await renderToString(h(DpRow, { label: '缩放' }, () => 'x'))
    expect(html).not.toContain('dp-hint')
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `pnpm test src/components/ui`
Expected: FAIL（无法解析 `./DpSection.vue` / `./DpRow.vue`）

- [ ] **Step 3: 实现两个组件**

`DpSection.vue`：`section.dp-section` > `div.dp-section-head`（`h3.dp-section-title` + `v-if="$slots.actions"` 的 `div.dp-section-actions`）+ `div.dp-section-body`。样式：`dp-section`/`dp-section-body` 为 `column + gap: 8px`；`dp-section-head` 为横向 `gap: 8px`；`dp-section-title` `margin: 0; font-size: 13px; font-weight: 600;`；`dp-section-actions` `margin-left: auto; display: flex; gap: 6px; align-items: center;`。scoped。

`DpRow.vue`：`div.dp-row` > `span.dp-row-label` + `div.dp-row-field` + `v-if="$slots.hint"` 的 `div.dp-hint`。样式：`dp-row` 横向 `gap: 8px; flex-wrap: wrap; align-items: center; font-size: 12px;`；`dp-row-label` `flex: 0 0 76px; opacity: 0.7;`；`dp-row-field` 横向 `gap: 8px; flex-wrap: wrap; align-items: center; min-width: 0;`。scoped。

- [ ] **Step 4: 运行测试确认通过**

Run: `pnpm test src/components/ui`
Expected: PASS（7 个用例）

- [ ] **Step 5: 全量验证并提交**

Run: `pnpm test && pnpm build`
Expected: 全绿

```bash
git add src/components/ui/DpSection.vue src/components/ui/DpRow.vue src/components/ui/DpSection.test.ts src/components/ui/DpRow.test.ts
git commit -m "feat(settings): add DpSection/DpRow layout components"
```

---

### Task 2: controls.css 控件类增补

**Files:**
- Modify: `src/styles/controls.css`

**Interfaces:**
- Produces（Task 3–6 使用）：`.dp-check`、`.dp-choice`、`.dp-choices`、`.dp-chip`（+ `.is-active`）、`.dp-hint`、`.dp-message`（+ `.ok` / `.error`）、`.dp-btn.primary`。

- [ ] **Step 1: 追加控件类**

在 `.dp-radio, .dp-range` 规则的选择器列表中加入 `.dp-check`（三者在 `controls.css:52` 附近的 accent-color 规则）。文件末尾追加：

```css
.dp-choice {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.dp-choices {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.dp-chip {
  border: 1px solid var(--dp-color-outline-variant, #c9d2de);
  border-radius: 999px;
  padding: 3px 12px;
  background: transparent;
  color: inherit;
  font-size: 12px;
  cursor: pointer;
}

.dp-chip.is-active {
  background: var(--dp-color-primary, #0b57d0);
  border-color: var(--dp-color-primary, #0b57d0);
  color: var(--dp-color-on-primary, #ffffff);
}

.dp-hint {
  font-size: 11px;
  opacity: 0.55;
}

.dp-message {
  margin: 0;
  font-size: 12px;
}

.dp-message.ok {
  color: var(--dp-color-success, #2e6b45);
}

.dp-message.error {
  color: var(--dp-color-error, #b3261e);
}

.dp-btn.primary {
  background: var(--dp-color-primary, #0b57d0);
  border-color: var(--dp-color-primary, #0b57d0);
  color: var(--dp-color-on-primary, #ffffff);
}
```

- [ ] **Step 2: 断言新类无裸色值**

Run: `grep -nE '#[0-9a-fA-F]{3,8}\b' src/styles/controls.css | grep -v 'var(--'`
Expected: 无输出（新类里出现的十六进制值都只作为 `var(--token, fallback)` 的 fallback）

- [ ] **Step 3: 构建验证并提交**

Run: `pnpm build`
Expected: 通过

```bash
git add src/styles/controls.css
git commit -m "feat(settings): add dp-check/dp-choice/dp-chip/dp-hint/dp-message control classes"
```

---

### Task 3: 迁移 GeneralPane 与 AboutPane

**Files:**
- Modify: `src/windows/settings/GeneralPane.vue`
- Modify: `src/windows/settings/AboutPane.vue`

**Interfaces:**
- Consumes: Task 1 的 `DpSection`/`DpRow`；Task 2 的 `dp-choice`/`dp-choices`/`dp-hint`/`dp-message error`。

- [ ] **Step 1: 改写 GeneralPane 模板**

结构（脚本不动）：

```
<DpSection title="通用行为">
  <DpRow label="关闭面板时">  radio 组（label 换 dp-choice，容器换 div.dp-choices） </DpRow>
  <DpRow label="界面语言">    dp-select（保持 disabled）+ span.dp-hint </DpRow>
</DpSection>
```

- [ ] **Step 2: 改写 AboutPane 模板**

```
<DpSection title="应用信息">  版本 / 简介 / 许可 三行 DpRow </DpSection>
<DpSection title="维护">      日志（dp-btn 原样）/ 更新（链接 + dp-hint） </DpSection>
```

`message` 行改为 `<p v-if="message" class="dp-message error">{{ message }}</p>`，放在 `dp-section` 之外、pane 根元素内。

- [ ] **Step 3: 删除两个文件里被替代的本地样式**

删除 `.pane/.row/.row-label/.choices/.choice/.hint/.message`（AboutPane）与 `.pane/.row/.row-label/.choices/.choice/.hint`（GeneralPane）的 scoped 规则；保留必要的根容器（如 `.pane` 只留 `display:flex; flex-direction:column; gap:16px`，可改名为任意类）。

- [ ] **Step 4: 验证**

Run: `pnpm test && pnpm build`
Expected: 全绿（`useSettings.test.ts` 不受影响）

Run: `grep -c "data-testid" src/windows/settings/GeneralPane.vue src/windows/settings/AboutPane.vue`
Expected: 数量与迁移前一致（两文件迁移前均为 0，不新增也不丢失）

```bash
git add src/windows/settings/GeneralPane.vue src/windows/settings/AboutPane.vue
git commit -m "refactor(settings): migrate General/About panes to DpSection/DpRow"
```

---

### Task 4: 迁移 PetPane 与 PanelPane

**Files:**
- Modify: `src/windows/settings/PetPane.vue`
- Modify: `src/windows/settings/PanelPane.vue`

**Interfaces:**
- Consumes: Task 1 组件；Task 2 的 `dp-check`/`dp-choice`/`dp-hint`/`dp-message ok`。

- [ ] **Step 1: 改写 PetPane 模板**

```
<DpSection title="外观">
  <DpRow label="缩放">      dp-number（data-testid="pet-scale"）+ dp-hint “0.5× – 2×” </DpRow>
  <DpRow label="置顶">      checkbox 加 class="dp-check"，label 换 dp-choice </DpRow>
  <DpRow label="点击穿透">  dp-check + dp-choice + 支持性 dp-hint（v-if 原样） </DpRow>
</DpSection>
<DpSection title="行为">
  <DpRow label="待机间隔">  两个 dp-number（data-testid="idle-min"/"idle-max"）+ “至” + dp-hint “毫秒” </DpRow>
  <DpRow label="位置">      dp-select（handler 原样） </DpRow>
</DpSection>
```

- [ ] **Step 2: 改写 PanelPane 模板**

```
<DpSection title="外观">
  <DpRow label="卡片透明度">  dp-number + dp-hint “0.3 – 1” </DpRow>
  <DpRow label="列数">        dp-number + dp-hint “4 – 12” </DpRow>
  <DpRow label="卡片标题">    dp-check + dp-choice </DpRow>
</DpSection>
<DpSection title="布局">
  [重置布局] dp-btn danger（原样）+ dp-hint    ← 块标题已是“布局”，此块不用 DpRow，按钮直接放内容容器
</DpSection>
```

`message` 改为 `<p v-if="message" class="dp-message ok">{{ message }}</p>`。

- [ ] **Step 3: 删除被替代的本地样式，验证并提交**

删除两个文件的 `.pane/.row/.row-label/.choice/.hint/.message` scoped 规则。

Run: `pnpm test && pnpm build`
Expected: 全绿

Run: `grep -o 'data-testid="[^"]*"' src/windows/settings/PetPane.vue`
Expected: 恰好 `pet-scale`、`idle-min`、`idle-max` 三个

```bash
git add src/windows/settings/PetPane.vue src/windows/settings/PanelPane.vue
git commit -m "refactor(settings): migrate Pet/Panel panes to DpSection/DpRow"
```

---

### Task 5: 迁移 PluginsPane

**Files:**
- Modify: `src/windows/settings/PluginsPane.vue`

**Interfaces:**
- Consumes: Task 1 组件；Task 2 的 `dp-hint`/`dp-message error`。

- [ ] **Step 1: 改写模板**

```
<DpSection title="已安装">
  <template #actions>
    <button type="button" class="dp-btn" data-testid="install-plugin" @click="install">从目录安装…</button>
  </template>
  <p v-if="error" class="dp-message error">{{ error }}</p>
  插件列表 v-for 原样（.row 卡片行保留本地样式）
  空状态 p 原样
</DpSection>
<DpSection title="安全提示">
  两条提示 p 换 class="dp-hint"（文案原样）
</DpSection>
```

顶部原来的 `<p v-if="error">` 移入 `已安装` 块内。`.install` 的 `align-self: flex-start` 样式随按钮进 actions 而删除。

- [ ] **Step 2: 清理本地样式，验证并提交**

删除 `.hint`（保留 `.row/.info/.name/.version/.meta/.bad/.error/.ok/.off/.actions/.empty` 等列表专属样式）；`.error` 文本样式并入 `dp-message error`（列表内 `.bad` 保留）。

Run: `pnpm test && pnpm build && grep -o 'data-testid="[^"]*"' src/windows/settings/PluginsPane.vue`
Expected: 全绿；testid 仍含 `install-plugin` 与 `plugin-*`

```bash
git add src/windows/settings/PluginsPane.vue
git commit -m "refactor(settings): migrate PluginsPane to DpSection"
```

---

### Task 6: 迁移 ThemePane

**Files:**
- Modify: `src/windows/settings/ThemePane.vue`

**Interfaces:**
- Consumes: Task 1 组件；Task 2 的 `dp-btn`/`dp-icon-btn`/`dp-input`/`dp-chip`/`dp-choice`/`dp-hint`/`dp-message error`。

- [ ] **Step 1: 按三个块改写模板**

```
<p v-if="notice" class="dp-message error">{{ notice }}</p>   ← 新增：notice 此前从未渲染，恢复既定意图
<DpSection title="主题库">
  主题卡片墙 v-for + card-import（.card 系列样式保留本地；@click/@contextmenu 原样）
</DpSection>
<DpSection title="主题设置">
  <DpRow label="明暗">  dp-radio 三选（name="color-mode"，handler 原样，容器 div.dp-choices + label dp-choice） </DpRow>
</DpSection>
<DpSection title="配色编辑">
  <template #actions>
    保存按钮（:disabled="!settings.general.themeDirty"，原样）+ 整套恢复默认按钮（原样）
  </template>
  save-row 表单（v-if="saveOpen" 原样；.text-input 换 dp-input，按钮换 dp-btn/dp-btn primary）
  scheme-tabs：.chip 换 dp-chip（:class is-active 逻辑原样）
  token-list / token-row / color-input / hex-input：保留本地，仅 .text-input→dp-input、.icon-btn→dp-icon-btn（恢复默认按钮）、行内 .hint→dp-hint、行内 .error→dp-message error
</DpSection>
```

右键菜单 `.menu/.menu-item` 保留本地样式与逻辑。

- [ ] **Step 2: 删除被收编的本地样式**

删除 `.section/.section-head/.section-title/.head-actions/.mode-row/.mode-label/.btn/.icon-btn/.text-input/.chip/.hint/.error/.notice` 及 `.btn.primary/.btn:disabled`（disabled 态若 controls.css 没有，改用 `dp-btn:disabled` 现有规则——controls.css 已有 `.dp-btn:disabled`）。保留 `.card` 系列、`.swatch`、`.color-input`、`.hex-input`、`.token-list/.token-row/.token-name`、`.save-row/.name-input`、`.menu` 系列、`.dirty`。

- [ ] **Step 3: 验证并提交**

Run: `pnpm test && pnpm build`
Expected: 全绿

Run: `grep -n "class=\"btn\|class=\"chip\|class=\"text-input\|class=\"icon-btn\|class=\"hint" src/windows/settings/ThemePane.vue`
Expected: 无输出（旧类名清零）

```bash
git add src/windows/settings/ThemePane.vue
git commit -m "refactor(settings): split ThemePane into DpSection blocks and adopt dp-* controls"
```

---

### Task 7: 全量验证与手测清单

**Files:**
- 无新增/修改（验证任务）

- [ ] **Step 1: 自动化验证**

Run: `pnpm test && pnpm build`
Expected: 37+2 个测试文件全绿（新增 DpSection/DpRow 测试），vue-tsc 通过

- [ ] **Step 2: testid 汇总复查**

Run: `grep -rho 'data-testid="[^"]*"' src/windows/settings | sort`
Expected: 包含 `install-plugin`、`pet-scale`、`idle-min`、`idle-max`、`plugin-*`；无丢失

- [ ] **Step 3: 本地行样式残留复查**

Run: `grep -rn "row-label\|\.hint {\|\.choice {" src/windows/settings/*.vue`
Expected: 无输出（PluginsPane 的列表 `.row` 不在匹配内）

- [ ] **Step 4: 手测清单（`pnpm tauri dev`）**

逐页核对并记录：每个块的标题层级（pane h2 → 块 h3）；明/暗两套主题下 chip、按钮、hint、message 的可读性；ThemePane 右键菜单位置正常；保存表单展开/收起；主题页操作后的 `notice` 提示可见（导入失败、删除主题等路径）。

```bash
git add -A && git status --short   # 若有零散修正则一并提交
```

（本任务预期无代码产出；如有手测修正，按同样规范提交 `fix(settings): polish after visual pass`。）
