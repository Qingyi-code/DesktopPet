# 插件适配 M3 主题系统 — 设计文档

日期：2026-12-06 · 状态：待批准

## 意图与动机

M3 主题系统（颜色 41 token、排版角色、4dp 间距刻度、MWC 组件）已在宿主落地，但插件层只有一个口头事实：卡片是同文档 Shadow DOM，token 能继承进去，宿主注册的 MWC 自定义元素技术上可用。这一切都没有写进插件 API 契约——第三方插件不敢用（宿主升级可静默移除），内置插件也没用它（4 个插件的 UI 全部手搓 CSS）。

目标：把"插件能访问什么"升格为稳定契约，并把内置插件迁到这套系统上，作为官方示范。

## 现状事实（已核实）

- 卡片挂载：`CardHost.vue:134` 对每个卡片实例 `attachShadow({ mode: 'open' })`，`mount(el)` 的 `el` 是 shadow root 内的 div。CSS 自定义属性跨 shadow 边界继承，选择器不穿透。
- MWC 注册：`src/components/ui/m3/register.ts` 注册 16 个元素（filled/outlined/text-button、icon-button、checkbox、switch、radio、slider、outlined-text-field、outlined-select+select-option、list+list-item、divider、filter-chip、dialog），由 `src/main.ts` 顶层 import（`register.test.ts` 守门），全部窗口生效。
- 密度：MWC 紧凑 token（32px 行高系）在 `controls.css` `:root`，插件卡片内使用 MWC 自动获得紧凑密度（适合小卡片）；本轮设置域的 40px 恢复只作用于 `.settings-pane`，不影响面板窗口。
- token 面：颜色 41 个（`--md-sys-color-*`，明暗随主题切换）；排版 `--dp-font-xs/sm/md/lg` 4 档（契约决定：`--md-sys-typescale-*` 对插件不是稳定契约）；间距 `--dp-space-1..6`（4/8/12/16/24/32）。
- 插件形态：`plugins-src/` 下 4 内置插件 + `_template`，全部 Vue 编译为单文件 ESM，`manifest.json` 已带 `engines.pet`（现 `^1.0.0`）。
- 颜色适配现状：四插件颜色已走 token（自动随主题）；残留硬编码仅 chat 的 JPEG 压缩垫底白（技术需要）与阴影 rgba（elevation 惯例），均非主题色。

## Approaches

- **(a) 全量迁移 + 契约化（选定）**：3 个插件（stopwatch/weather/chat）的手搓控件换成可用 MWC 组件，notes 输入保留手搓；`docs/plugin-api.md` 契约化；`_template` 示范更新。一次到位，内置插件即官方示范。
- (b) 只迁 1 个示范（否决）：改动最小，但"能用则用"未落地，chat/weather 仍是反例。
- (c) 仅契约化（否决）：用户明确要求能用则用。

## 设计

### 1. 契约化（`docs/plugin-api.md`）

**重组而非新增**：吸收既有 "Host UI Kit v1" 章节（15 组件 + 破坏性变更承诺）与 ThemeAccess 的颜色 token 清单为单一"主题与组件"章节，避免两份重叠契约；"推荐新代码用 `--md-sys-typescale-*`"的句子改回与排版契约决定 (b) 一致（`--dp-font-*` 为稳定层，typescale 仅可读、非契约）。升格为稳定契约（受 `engines.pet` 版本约束：清单变更必须升 minor，第三方插件按 `^1.x` 声明即受保护；宿主本轮不实现机器校验，"升 minor"是发布纪律承诺，机器校验另开任务）：

- **可用组件清单**：15 个 MWC 元素（不含 `md-dialog`——沿用既有 `m3/tags.ts` 的宿主专属政策），含"宿主承诺持续注册、移除是破坏性变更"。
- **颜色 token**：41 个 `--md-sys-color-*` 清单（或指向 `tokens.css` 为准），声明随明暗/主题切换自动生效，canvas 场景用 `theme.getColor()` + `onChange`。
- **排版 token**：`--dp-font-*` 4 档（12/14/16/14px）；说明 `--md-sys-typescale-*` 是宿主实现细节不在契约内。
- **间距 token**：`--dp-space-1..6`（4/8/12/16/24/32）入契约。
- **密度条款（按实情分述）**：`:root` 的 8 个紧凑尺寸 token（按钮容器高 ×3、outlined-text-field 上下 space、icon-button 三项、filter-chip）列为稳定值；switch/slider/select/list 等未覆盖组件按 M3 默认尺寸描述。
- **运行环境说明**：卡片在 Shadow DOM（样式自带、选择器不穿透、变量可继承）；MWC 元素可直接书写（插件 vite 配置已配 `isCustomElement`）。

### 2. 内置插件迁移（能用则用，逐控件）

| 插件 | 手搓控件 | 迁移为 |
|---|---|---|
| stopwatch | `.tm-btn` 主/次按钮 ×3 | `md-filled-button` / `md-outlined-button` |
| stopwatch | `.tm-field` 52px 数字输入 | **保留手搓**（特小尺寸，MWC 外壳不适配） |
| weather | `.wx-refresh` 图标按钮 | `md-icon-button`（自转动画保留在图标 slot 内） |
| weather | `.wx-input` 城市输入 | `md-outlined-text-field` |
| weather | `.wx-btn` 查询按钮 | `md-filled-button` |
| chat 面板卡 | 发送按钮、输入框、列表类控件 | `md-filled-button` / `md-outlined-text-field` / `md-list` 按现有交互逐个映射 |
| chat 展开窗口 | ComposeBox、SidebarPanel 等同上 | 同上映射（Vue 模板直接写 md-* 标签）；**手搓浮层/对话框保留**（md-dialog 为宿主专属，不入契约） |
| notes | 无边框标题 + 正文输入 | **整体保留手搓**（无壳沉浸式布局，MWC 外壳冲突） |

迁移原则：布局/间距 CSS 保留手写（卡片版式自由），只替换"控件本体"；换后删除对应手搓样式；尺寸档位用 `--dp-space-*`/`--dp-font-*`。

### 3. 模板更新（`plugins-src/_template`）

App.vue 示范至少一处 MWC 控件用法 + 注释指向 plugin-api.md 新章节。

### 4. 插件源入库、身份与部署

- `plugins-src/` 未跟踪文件（weather 全目录等）落盘提交。
- **weather 身份归位**：`plugins/com.desktoppet.weather`（旧手写版，已安装）由 Vue 重写版替换；重写版 manifest id 从 `com.desktoppet.weather-vue` 改回 `com.desktoppet.weather`（cardId `weather` 不变，用户现有布局实例不丢）。本设计解除此前"`plugins/` 目录不动"的分支约定——迁移产物必须更新已安装副本才会生效。
- 部署链：`plugins-src/<id>` 经 vite 构建产出单 ESM，更新 `plugins/<id>/index.js`（构建与安装步骤纳入各插件迁移任务）；manifest、文档同步。
- **文档守门修正**：`plugin-docs.test.ts` 实际缺失的是 `com.desktoppet.notes-vue` 的文档（非 weather），守门只扫 `docs/*.md` 顶层——按此补写（写入现有插件文档文件或 plugin-guide.md，满足守门且不建子目录）。

## 非目标

- notes 输入重构、stopwatch 数字输入换壳
- 插件字号归档（weather 6 档手写字号保留；`--dp-font-*` 推荐不强制）
- 宿主密度/组件实现改动（契约只承诺现状）
- JPEG 垫底白、阴影 rgba 等"非主题色"的 token 化

## 验证

- 各插件既有测试（chat/notes/stopwatch/weather 的 *.test.js）随迁移更新并通过
- `plugin-docs.test.ts` 转绿（weather 文档补写）
- 新增守门：契约文档列出的组件清单与 `register.ts` 实际注册一致（防文档漂移）
- Tauri 手动冒烟：四个插件卡片明暗两主题观感、MWC 控件在卡片小尺寸下不溢出、chat 展开窗口交互正常

## 留给实现者的

- chat 各控件到 md-* 的逐个映射细节（按现有交互等价替换，本设计给出原则）
- 契约文档章节的组织与措辞
- 迁移中发现的第三种例外按"能用则用"原则就地裁决并在 PR 描述记录
