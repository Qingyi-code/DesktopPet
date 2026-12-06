# 排版体系升级（M3 typescale）设计

日期：2026-12-06
状态：已批准（2026-12-06，实施计划见 docs/superpowers/plans/2026-12-06-typography.md）
背景对话：用户反馈"设置界面的字体样式和大小混乱，字体与组件相比较偏小"。
契约决定（用户流程性批准，采纳推荐项 b）：新增的 `--md-sys-typescale-*` 变量按**宿主实现细节**对待——plugin-api.md 如实列出但不承诺数值稳定；插件侧稳定的字号承诺仍走 `--dp-font-*` 四个别名。

## 意图与动机

现状有三层问题：

1. **层级无法区分**：全项目只有 4 档字号 token（`--dp-font-xs/sm/md/lg` = 11/12/13/15px），行标签、hint、正文挤在 1px 级差里，视觉上分不出主次。
2. **体系外的字号**：24 处硬编码 `font-size: 9–13px` 散落在 AddCardDrawer、PetWindow、PanelWindow、CardPlaceholder、UndoBar、WindowChrome 等组件里，同一层级在不同页面用不同大小。
3. **组件与文字落差**：MWC 组件内部字号跟随 M3 type scale 默认值（输入框 body-large 16px、按钮 label-large 14px），而旁边的行标签只有 12px——"字体比组件小"的直接原因。

目标：引入 M3 的 type scale 角色（`--md-sys-typescale-*`，**采用 M3 默认数值**）作为全项目唯一排版来源；MWC 组件与宿主 CSS 同源；24 处硬编码归位；`--dp-font-*` 从宿主内部退役（保留别名维持插件契约）。

## 目标 / 非目标 / 反目标

**目标**

- `:root` 声明用到的 typescale 角色（M3 默认值），宿主自有 CSS 与 MWC 组件同源消费。
- 硬编码字号清零（`src/` 内不再有 `font-size: <n>px`，MWC 图标尺寸类变量除外）。
- 层级差拉开到可辨识（正文 14、hint 12、标题 16）。
- 插件契约不破坏（`--dp-font-*` 变量保留，值随体系更新并在文档中注明）。

**非目标**

- 不动颜色与形状 token（上一轮迁移成果冻结）。
- 不做用户可调字号、不做每窗口独立缩放。
- 不改窗口尺寸与整体密度（仅必要的行高/间距微调）。
- 不引入自定义字体文件（保持 system-ui 字体栈）。
- 不追求 15 个角色全量声明——只声明实际用到的子集。

**反目标（做了就算失败）**

- 插件文档里的 font token 突然消失（UI Kit 契约破坏）。
- MWC 组件内部字号被逐组件硬编码覆盖（绕过角色体系，制造新的第二来源）。

## 方案（已与用户讨论，第 3 项被选中）

1. **只调组件侧**：把 MWC 字号变量指到现有 `--dp-font-*`。被否——不解决混乱与偏小，只抹平落差。
2. **typescale + 紧凑定制值**（body-large 14 / body-medium 13…）。被否——用户最初抱怨就是"偏小"，定制值只解决混乱。
3. **typescale + M3 默认值**（body-large 16 / body-medium 14 / body-small 12 / label-large 14 / label-medium 12 / label-small 11 / title-medium 16 / headline-small 24）。**选中**——一步到位，设置页 720×640 容纳 14px 标签无压力；间距微调随实施进行。

## 生效机制（已验证，方案成立的前提）

MWC 编译产物直接引用全局角色变量并带 M3 默认值兜底，例如
`var(--md-filled-text-field-input-text-size, var(--md-sys-typescale-body-large-size, 1rem))`。
因此在 `:root` 声明 `--md-sys-typescale-*` 后**所有 MWC 组件自动跟随**，无需逐组件覆盖；既有的 MWC 紧凑高度 token（32px 按钮等）保留不动。

注意：组件的字体族兜底是 `var(--md-ref-typeface-plain, Roboto)`。不声明 `*-font` 会让 MWC 文字落到 Roboto，与宿主 system-ui 栈不一致——所以 `*-font` 必须声明。

## 设计

### 1. 角色子集（8 个，声明在 `src/styles/tokens.css` 的 `:root`）

| 角色 | size | weight | line-height | 用途 |
|---|---|---|---|---|
| `body-large` | 1rem (16px) | 400 | 1.5rem | 输入框文字（MWC 默认）、正文主层级 |
| `body-medium` | 0.875rem (14px) | 400 | 1.25rem | 行标签（DpRow）、pane 正文、次要正文 |
| `body-small` | 0.75rem (12px) | 400 | 1rem | hint、说明文字 |
| `label-large` | 0.875rem (14px) | 500 | 1.25rem | 按钮文字（MWC 默认）、强调性标签 |
| `label-medium` | 0.75rem (12px) | 500 | 1rem | 徽标、尺寸标签 |
| `label-small` | 0.6875rem (11px) | 500 | 1rem | 最小徽标（抽屉尺寸 badge 10px→11px） |
| `title-medium` | 1rem (16px) | 500 | 1.5rem | 分组标题（DpSection）、窗口标题 |
| `headline-small` | 1.5rem (24px) | 400 | 2rem | md-dialog 标题（MWC 默认，显式声明固化） |

每个角色声明四值：`-font`（`system-ui, -apple-system, 'Segoe UI', sans-serif`）、`-size`、`-weight`、`-line-height`。`-tracking` 不声明（组件保留自己的默认 letter-spacing）。数值严格取 M3 默认（含 `title-medium` 的 weight 500，不沿用现在 DpSection 的 600——"值全默认"是本方案与方案 2 的本质区别）。已核对 MWC 15 个注册组件 + dialog 实际消费 body-large/body-medium/body-small/label-large/label-medium/headline-small 六个角色，`title-medium` 与 `label-small` 仅供宿主自有 CSS 使用。

### 2. 宿主 CSS 迁移规则（层级 → 角色）

- `DpSection` 标题 → `title-medium`；`DpRow` 标签 → `body-medium`；`#hint` → `body-small`。
- 硬编码映射规则（builder 逐处套用，按"这个文字在层级里是什么"判断；实测硬编码字面量约 19 处，builder 以 grep 为准）：
  - 9px / 10px 徽标 → `label-small` 或 `label-medium`；抽屉 9px 箭头（▸）不是文字：其字号改用 `var(--md-sys-typescale-label-small-size)` 引用而非字面量——守门只禁字面量，不做豁免；
  - 11px → `label-medium`；
  - 12px 正文/控件随行文字 → `body-medium`；12px 的 hint/徽标 → `body-small` / `label-medium`；
  - 13px 标题（WindowChrome 标题栏）→ `title-medium`，若 40px 标题栏里显大则降为 `body-large`（builder 视觉决定，两案都合规）；
  - 15px 图标字形（原 `--dp-font-lg` 用途）→ 删除字号声明，由 `--md-icon-button-icon-size` 控制。
- 现有 `var(--dp-font-*, <px> 兜底)` 全部替换为对应角色变量，兜底值写 M3 默认（如 `var(--md-sys-typescale-body-medium-size, 0.875rem)`）。

### 3. `--dp-font-*` 处理（插件契约兼容）

- `tokens.css` 中 4 个变量保留，值改为指向角色别名，并加 deprecated 注释：
  - `--dp-font-xs: var(--md-sys-typescale-body-small-size)`（11→12px）
  - `--dp-font-sm: var(--md-sys-typescale-body-medium-size)`（12→14px）
  - `--dp-font-md: var(--md-sys-typescale-title-medium-size)`（13→16px）
  - `--dp-font-lg: var(--md-sys-typescale-label-large-size)`（15→14px）。该别名宿主内已无消费者、原用途"图标按钮字形"已由 `--md-icon-button-icon-size` 接管；plugin-api.md 照实改写用途为"通用强调字号"，并给出迁移提示（建议插件改用 `--md-sys-typescale-label-large-size`）。数值倒挂（lg == sm == 14px < md 16px）是沿用 M3 角色值的自然结果，接受。
- 这是插件可见的**值变化**（非 API 破坏：token 名与类型不变）。`docs/plugin-api.md` 的字号表更新数值并注明"随排版体系升级调整"。
- 宿主内部代码不再引用 `--dp-font-*`（grep 守门），只有别名定义本身与插件可见。
- 现有约 20 处 `var(--dp-font-xs/sm/md)` 消费者**严格按别名一一对应**替换（xs→body-small、sm→body-medium、md→title-medium），不做语义重选；只有硬编码位点按第 2 节规则按层级选 body/label。

### 4. 密度与间距微调

- 32px 控件高度与 14px 文字共存：MWC text-field 有 4px 上下内边距 token，builder 核对 16px 输入文字在 32px 高度内不裁切；**若裁切，回退方案**（已批准的预案）：`--md-outlined-text-field-input-text-size: var(--md-sys-typescale-body-medium-size)`，其余组件保持默认。
- `DpRow` / `DpSection` / 抽屉行高的微调以"不出现溢出、不出现换行错位"为限，具体值由 builder 定。
- dialog 标题 24px 在 420px 宽编辑器内验证不换行。

### 5. 测试与守门

- `src/styles` 无既有测试：新增 tokens 守门测试（放 `src/theme/tokens.test.ts` 或就近），断言：8 角色 × 4 属性已声明；`--dp-font-*` 别名指向角色变量。
- grep 守门：`src/**/*.vue|css` 无 `font-size: <数字>px` 硬编码（豁免清单：无；图标尺寸走 `--md-icon-button-icon-size`）。
- 全量回归：`pnpm test`、`pnpm build`、`cargo test`（字体不涉 Rust，但守门跑一遍防意外）。
- 手动冒烟并入 Tauri 冒烟清单：设置七页签、抽屉、撤销条、dialog、卡片窗口逐页看字号层级。

## 约束

- 基线是刚完成的 M3 迁移（commits f3bf1a9..ce6d177），在其分支 `feat/chat-plugin` 上继续。
- MWC `@material/web@2.5.0` 固定版本，其 token 名以包内 `_md-sys-typescale.scss` / 组件 `cssresult.js` 实测为准（已在设计期抽查 text-field / filled-button / dialog 三处）。

## 遗留给 builder 决定

- 24 处硬编码的逐处映射表（按第 2 节规则套用，规则覆盖不了的单处自行判断并记录）。
- 间距/行高微调的具体数值。
- WindowChrome 标题栏最终用 `title-medium` 还是 `body-large`（两案都已批准）。
- tokens 守门测试放哪、怎么组织（建议随 `src/theme` 既有测试风格）。
