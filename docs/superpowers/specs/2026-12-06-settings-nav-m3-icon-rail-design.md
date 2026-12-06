# 设置窗口导航 M3 图标化（Navigation Rail）短设计

日期：2026-12-06 · 状态：已批准（用户确认"按你的推荐"，Native 执行）

## 意图与原因

设置窗口左侧导航当前是 104px 宽的竖排文字标签按钮，希望更贴近 M3：改为 M3 Navigation Rail 形态——竖排 `md-icon-button`，图标下带 `label-medium` 小字，选中态为 `secondary-container` 药丸 + 实心图标变体（FILL 1）。保留文字小标签是因为 7 个页签中"功能面板 vs 插件""通用 vs 宠物"纯图标难以辨认。

## 目标 / 非目标

- 目标：`SettingsPage.vue` 导航替换为图标+小字；图标离线可用；保持既有 pane 切换行为与 `data-testid` 命名。
- 非目标：不改各 pane 内容与布局算法；不改其他窗口的图标（面板窗口维持现有 Unicode 字形）；不做键盘快捷键导航。

## 决策（用户已选）

- 形态：Navigation Rail（图标+小字），而非纯图标 `md-icon-button`。
- 图标来源：npm 包 `material-symbols`（0.50.0，rounded 变量字体，本地打包、离线可用）。此决定修订 `2026-12-06-material3-migration-design.md` 原"不引入 Material Symbols"约束。
- 图标映射：general→tune、theme→palette、pet→pets、panel→dashboard、llm→psychology、plugins→extension、about→info。

## 约束

- `@material/web` 固定 `^2.5.0`、按组件导入；间距走 `--dp-space-*`；设置窗口 40px 密度 token 留在 `SettingsPage.vue`；导航顺序 §8.6 不变。
- `md-icon-button` 不再外包 `<button>`（嵌套按钮非法）；`aria-label` 必备。

## 交给实现者

- `SettingsNav.vue`（layout/）承载 TABS 与样式，导出 `TabId`；`SettingsPage.vue` 只保留 `active` 状态。
- 测试沿用 renderToString 断言模式；无 spec 覆盖的输入类见计划 Review Focus。
