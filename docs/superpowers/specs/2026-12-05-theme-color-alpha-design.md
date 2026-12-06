# 主题配色支持 alpha 通道 · 简短设计

日期：2026-12-05

## 意图

设置 → 主题 → 配色编辑的颜色 token 支持 alpha 通道：hex 输入接受 `#RGBA`/`#RRGGBBAA`，取色器只改 RGB 部分、保留已有 alpha，且对带 alpha 的值不再置灰。主题文件层与运行时零改动（值原样进 CSS 变量）。

## 备选方案

1. **只扩展 hex 输入（选定）**：改动最小、界面不变密；透明度靠手敲 hex 尾部两位。
2. hex 扩展 + 每 token 透明度滑块：直观但每行多一个控件（14 行），被否。

## 决定

- 新建 `src/lib/color.ts`（可单测的纯函数，ThemePane 引用）：
  - `isValidColor(value: string): boolean` — 接受 `#RGB`/`#RGBA`/`#RRGGBB`/`#RRGGBBAA`，其余 false。
  - `rgbPart(value: string): string` — 归一化为 `#RRGGBB`（4/8 位剥掉 alpha；3/4 位展开），非法返回 `''`。
- `ThemePane.vue`：
  - 校验换用 `isValidColor`；`hexOf`（供 `type=color`）换用 `rgbPart`——取色器永远显示 6 位 RGB。
  - 取色器 `:disabled` 从 `!isHex(...)` 改为 `!isValidColor(...)`：8 位值可点取色器，选定后 commit 的是 `rgbPart(新色) + 原 alpha 尾缀`。
  - commit 走原有 `commitColor`，hint 文案不变。
- alpha 对全部 14 个颜色 token 统一开放，无白名单。
- 导入主题校验（`parseThemeFile`）本就不拦颜色格式，不动。

## 留给实现者的

- 取色器 commit 时 alpha 尾缀的拼接细节（原值无 alpha 则产出 6 位）。
