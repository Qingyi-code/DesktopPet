# 统一圆形打点控件（DpCheck/DpRadio）设计（短）

日期：2026-12-05 · 状态：已与使用者对齐

## 意图

设置窗口的 checkbox/radio 目前是 macOS WebKit 原生拟物控件：复选框立体方框、单选框圆形，风格不统一。目标：统一为扁平「圆形打点」控件，封装为组件。

## 决策（使用者选定）

- 形态：checkbox 与 radio **完全同形**——16px 圆、1.5px 描边、选中内圆点；失去「多选/单选」的形态区分，是已接受的取舍。
- 实现：**包装组件**（非纯 CSS）：`DpCheck`（props checked/disabled，emit `change: [boolean]`）与 `DpRadio`（props name/value/checked/disabled，emit `change: [string]`），默认 slot 为文字，label 包 input 保留点击文字切换。
- 内部保留原生 input（`appearance: none` 自绘），键盘与无障碍行为不变。

## 迁移点

PetPane「置顶」「点击穿透」、PanelPane「显示标题栏」、GeneralPane「关闭面板时」、ThemePane「明暗」。

## 非目标

- 不动 `dp-select`/`dp-number`/`color-input`；不新增依赖；不改设置写入逻辑。
- controls.css 清理：删除被吸收的 `.dp-check`/`.dp-radio`/`.dp-choice`，保留 `.dp-range`。
