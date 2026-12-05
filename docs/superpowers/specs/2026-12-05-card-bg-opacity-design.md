# 卡片背景透明度 · 简短设计

日期：2026-12-05

## 意图

修正「卡片透明度」的语义：现在 `.dp-card` 用整体 `opacity`，文字与插件内容跟着变透明；应只调**卡片背景**的不透明度，内容始终全清晰。设置页标签改为「卡片背景透明度」。「模糊度」语义（卡片区域背后背景的模糊）本就正确，不改。

## 决定

- `CardFrame.vue`：删除 `.dp-card` 的 `opacity: var(--dp-card-opacity, 1)`；背景改为两行——先实色兜底，再 `color-mix(in srgb, var(--dp-color-surface-container) calc(var(--dp-card-opacity, 1) * 100%), transparent)`；hover 态 `.dp-card:hover` 对 `surface-container-high` 同样处理。
- `ThemePane.vue`：标签「卡片透明度」→「卡片背景透明度」，hint 仍为 0.3 – 1。
- `PanelWindow.vue`：写 `--dp-card-opacity` 的逻辑与钳制（0.3–1）不变，仅更新注释说明新语义。
- 数据字段 `panel.cardOpacity` 名称不变（改名会破坏现有 settings.json）。
- 组件窗口 `--dp-card-opacity` 缺省为 1 → color-mix 100% = 实色，视觉不变。

## 留给实现者的

- color-mix 的兜底写法顺序（实色在前、color-mix 在后）；文案微调。
