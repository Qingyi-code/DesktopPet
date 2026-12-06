# 面板设置分组与主题页重排 设计（短）

日期：2026-12-06
状态：已与需求方逐条确认

## 意图

设置页两处信息架构整理：功能面板的设置项按"管什么"分组；主题页把低频的"生成主题"收进悬浮窗，只留两节。同时把滑块的固定范围文本统一成实时值显示。

## 目标 / 非目标

目标：
1. 主题页删除「圆角」设置节（`ThemePane.vue` 的整个 `DpSection title="圆角"` 及其编辑逻辑）。
2. 功能面板（`PanelPane.vue`）从「外观 + 布局」整理为「背景 + 卡片设置 + 布局设置」三节。
3. 卡片设置新增「卡片圆角」，使用独立 token，与 `radius-sm/md/lg` 区分。
4. 所有滑块右侧统一实时显示当前值，删除原范围/单位文本。
5. 主题页「生成」节改为 M3Dialog 悬浮窗，入口按钮「＋ 生成主题」放在主题库标题下方；改后主题页只剩「主题库」「主题设置」两节。

非目标：
- 不删除 `radius-sm/md/lg` 三个 token，也不动主题文件的 `shape` 字段——输入框、列表项等仍在消费，导入的主题可能带 shape。只是设置页不再提供编辑入口。
- 不改滑块的取值范围与保存行为。

## 方案取舍

- 背景设置归属：曾考虑并入布局设置或卡片设置；定为**独立成组「背景」**（需求方选择）——它描述的是面板底子，与卡片属性、布局网格都不是一类。
- 卡片圆角形式：滑杆 0–24px（需求方采纳建议）而非文本框填 `14px`——拖动时卡片实时跟随，不需要手动带单位。
- 卡片圆角的存放：沿用 `panel.cardOpacity/cardBlur` 的既有模式（settings 字段 → 根元素 CSS 变量），不进主题文件 shape——它是全局面板偏好，不是配色。
- 滑块实时值：改 `M3Slider` 组件统一实现，而不是每处各绑一个 hint ref。

## 设计要点

### 1. 主题页删圆角节
- 删 `ThemePane.vue` 模板 102–119 行及 `commitShape/resetOne/shapeOf/labelOf`、`LABELS`、`LENGTH` 正则、`SHAPE_TOKENS/updateShape/resetShape` 的导入与调用。
- `theme/library.ts` 的 `updateShape/resetShape` **保留**：`library.test.ts` 用它们构造带脏标记的状态，且它们是主题库 API，不是 UI 专属。

### 2. 功能面板三节
- 「背景」：背景模式单选（跟随主题/自定义图片）、壁纸预览与选择按钮。
- 「卡片设置」：卡片背景透明度、模糊度、卡片圆角（新）、卡片标题开关。
- 「布局设置」：列数、重置布局。

### 3. 卡片圆角独立 token
- `settings.panel.cardRadius`：number，0–24，默认 14；`DEFAULT_SETTINGS` 增项，`normalizeSettings` 用 `clampNumber` 夹取（对齐 `cardBlur` 写法）。
- `PanelWindow.vue` 应用处（现 281–283 行旁）写 `--dp-card-radius: Npx` 到根元素。
- `CardFrame.vue:20` 改为 `border-radius: var(--dp-card-radius, 14px)`；删除对 `--dp-shape-radius-md` 的引用。
- PanelPane 中用 `M3Slider`（min 0 / max 24 / step 1），实时值显示见第 4 条。

### 4. 滑块实时值
- 实现前核对：全项目只有三个滑块——PanelPane 的模糊度、卡片背景透明度，ThemePane 的对比度（已是实时值）。宠物页（缩放/待机间隔）与模型编辑器（温度/最大回复）用的是 `M3TextField` 数字输入框，不在本需求范围。
- `M3Slider.vue` 组件内监听 `input` 事件（拖动中即触发）维护实时显示，滑块右侧渲染当前值；`change` 语义不变（松手才落盘保存）。不引入单位后缀 prop——行 label 已表意，YAGNI。
- 迁移点（删除原固定 hint，范围文本不保留）：模糊度「0 – 40 px」、透明度「0.3 – 1」、对比度的 `{{ draft.contrast }}` hint 全部删除，由组件统一显示。
- 仅滑块受影响；`#hint` 的说明类文本（如"关掉后插件立刻拿到 config 错误"）不动。

### 5. 生成主题 → 悬浮窗
- 新建 `ThemeGenerateDialog.vue`（或等价命名），结构对齐 `LlmModelEditor.vue`：`M3Dialog` + `Teleport to=".settings-root"`，内容为现「生成」节的种子色/风格/对比度/成功色/重新生成与 `sourceSummary`。
- 入口：主题库 `DpSection` 内、卡片墙上方放 `md-outlined-button`「＋ 生成主题」，样式对齐 LlmPane 的 `model-add`。
- 打开时用当前 `draft`（沿用现有 regenerate 状态），关闭即收回；`regenerateTheme` 行为不变。
- 改后 ThemePane 顶层只有「主题库」「主题设置」两节 + 保存按钮/表单（保留在主题设置节内）。

## 交给实现者的决定

- `M3Slider` 实时值的 DOM 结构与样式（不破坏现有 md-slider 布局）。
- 对话框组件内部状态组织（草稿底稿归对话框所有，打开时从当前主题 source 初始化）。
- 测试同步：`ThemePane.test.ts`、`M3Slider.test.ts` 覆盖实时值、为对话框与 PanelPane 新增轻量 SSR 测试（对齐现有 renderToString 风格）。
