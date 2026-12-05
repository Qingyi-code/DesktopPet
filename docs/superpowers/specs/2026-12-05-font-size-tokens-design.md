# 设置面板字号设计令牌（font-size tokens）设计（短）

日期：2026-12-05 · 状态：已与使用者对齐（4 档方案）

## 问题

- 设置面板没有字号 token，16 处硬编码 px 散落在 controls.css、ui 组件与各 pane。
- 层级倒挂 bug：插件页 `.pane` 在布局迁移时丢失 `font-size: 12px` 基准，插件标题继承浏览器默认 16px，压过 13px 的「已安装」块标题。

## Token 定义（写入 `src/styles/tokens.css`）

```css
/* 字号：设置面板的四级文字层级 */
--dp-font-xs: 11px;  /* 辅助文字：hint、徽标、紧凑按钮文字 */
--dp-font-sm: 12px;  /* 正文与控件默认字号（缺省层级） */
--dp-font-md: 13px;  /* 块标题（DpSection / 分组标题） */
--dp-font-lg: 15px;  /* 图标按钮字形（面板内最大字号） */
```

## 使用说明（层级规范）

| 档位 | 用途 | 使用者 |
|---|---|---|
| `--dp-font-md` (13px) | 分组/块标题，配 `font-weight: 600` | DpSection h3；今后任何新增分块标题 |
| `--dp-font-sm` (12px) | 正文与控件默认：行标签、按钮、输入框、下拉、消息、导航 | DpRow、dp-btn、dp-select/input/number、dp-chip、dp-message、dp-choice、pane 基准字号 |
| `--dp-font-xs` (11px) | 辅助：hint、徽标、紧凑按钮文字 | dp-hint、dp-btn.sm、ThemeCard 名称 |
| `--dp-font-lg` (15px) | 图标按钮字形 | dp-icon-btn |

**关键规则**：块标题（md）永远大于内容（sm）；同层级内强调只用 `font-weight`（如插件名 600），**不再用字号**。新增文本元素先对号入座，禁止直接写 px。

## 迁移点

controls.css 9 处、DpSection/DpRow/ThemeCard 3 处、SettingsPage 2 处、ThemePane 2 处全部换 token（带原值 fallback）；六个 pane 根元素统一声明基准字号 `--dp-font-sm`（PluginsPane 为修复倒挂，其余为防再泄漏）。

## 非目标

- 不动设置面板外的字号（面板/宠物窗口、WindowChrome）。
- 不引入 rem/相对单位体系；沿用 px（桌面固定缩放场景）。
