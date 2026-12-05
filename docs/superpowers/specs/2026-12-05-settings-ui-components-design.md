# 设置窗口布局规范化 设计（短）

日期：2026-12-05 · 状态：已与使用者对齐（方案 A）

## 意图

设置窗口各 pane 的行样式（`.pane/.row/.row-label/.choices/.choice/.hint`）在 4 个 pane 里逐字复制，ThemePane 又自造一套 `.btn/.icon-btn/.text-input/.chip` 偏离 controls.css。目标：用两个布局组件 + 一组全局控件类统一，页面只允许用这两层搭积木。

## 决策

- **方案 A（轻组件）**：`src/components/ui/DpSection.vue`（props `title`；slots `actions`/default；h3 标题 + column 容器）与 `src/components/ui/DpRow.vue`（props `label`；slots default/hint；label 固定 76px）。插件卡片行、主题卡片、token 色值行是页面专属形态，保留本地样式，不做成通用组件。
- **控件规范化**：controls.css 增补 `.dp-check`、`.dp-choice`、`.dp-choices`、`.dp-chip`(+`.is-active`)、`.dp-hint`、`.dp-message`(+`.ok`/`.error`)；ThemePane 的本地 `.btn/.icon-btn/.text-input/.chip/.hint` 全部收编为 `dp-*`。
- **分块**（每页标题为块标题）：
  - 通用：`通用行为`（关闭面板时、界面语言）
  - 主题：`主题库`（卡片墙+导入）／`主题设置`（明暗模式）／`配色编辑`（actions=保存+整套恢复默认；保存表单、浅深切换 chips、token 列表）
  - 宠物：`外观`（缩放、置顶、点击穿透）／`行为`（待机间隔、位置）
  - 功能面板：`外观`（透明度、列数、卡片标题）／`布局`（重置布局+结果消息）
  - 插件：`已安装`（列表；actions=从目录安装…）／`安全提示`（两条 hint）
  - 关于：`应用信息`（版本、简介、许可）／`维护`（日志、更新）
- SettingsPage 的 pane-title（h2）不动，DpSection 用 h3，两级层级不变。

## 非目标

- 不改任何设置读写逻辑与事件处理；不动面板/宠物窗口样式。
- 不新增依赖；组件测试用 `vue/server-renderer` 的 `renderToString`（node 环境）。

## 附带修复

- ThemePane 的 `notice` ref 有赋值与样式但从未渲染：迁移时在页首补 `<p class="dp-message error">`（恢复既定意图）。
