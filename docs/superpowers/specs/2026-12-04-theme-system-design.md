# 主题系统完善 — 设计

日期：2026-12-04

## 意图

让用户能把自己的一套配色带进来、改出来、存下来，并把设置页的视觉统一到同一套 token 上：

1. 从 JSON 文件导入一份主题并立刻应用；
2. 用卡片墙浏览、选择主题，卡片上直接看出配色；
3. 在设置面板里改每个 token，改完即时生效、重启后还在；
4. 应用一份主题 = 默认主题整份打底，再用这份主题里写了的 token 覆盖；
5. 把当前主题保存进主题库（默认主题不可覆盖，保存会新建一条）；
6. 把主题库里指定的某一条导出成 JSON 文件，可备份、可分享、可再导入；
7. 设置窗口本身跟着主题走，原生控件统一视觉，不再露出浏览器默认样式。

## 现状（已读代码）

- `src/theme/{types,compile,runtime}.ts` + `default.json`：`ThemeFile` 有 `id/name/shape/schemes.{light,dark}`；`compileTheme` 把用户主题缺的 token 用内置主题补齐；`createThemeRuntime` 把 token 写成 `--dp-color-*` / `--dp-shape-*` 并设置 `data-scheme`；`initThemeBridge` 监听 `dp://settings-changed` 重新应用，每个窗口各跑一份。
- 设置里已有 `general.themeId` 与 `general.colorMode`（system/light/dark），通用页的下拉只硬编码了「默认」，注释写着"自定义主题目录扫描还没做"。
- 设置窗口已经使用 token（`var(--dp-color-*, 兜底)`），换主题时颜色会跟着变；但从未设置过 CSS `color-scheme`，深色下 `select` 浮层、数字输入框箭头、未选中 radio、滚动条仍是系统浅色。成功提示用的 `#2c7a4b` 是写死的，不在 token 里。
- 控件样式每个 pane 各写一套（`.select`、`select`、`input[type='number']`），`select` 没有 `appearance: none`，视觉不一致。
- `theme.scheme()` 读系统 `prefers-color-scheme`，用户在设置里强制深色时返回 `'light'`；`theme.onChange` 只跟系统切换走。`colorMode = system` 时，运行中切换系统深浅色宿主也不会重新应用。

## 目标

- 主题卡片墙：默认（不可删）+ 导入的 + 保存的；每张卡显示浅色/深色两排主要颜色。
- 应用语义见「语义」；切换主题不残留上一套 token。
- 导入：只读用户选中的单个 `.json`，≤ 256 KB；失败给可读原因，状态不变。
- 编辑：14 个颜色 + 3 个圆角，明暗两套分别编辑；非法输入不落盘；单 token 与整套都能恢复默认。
- 保存：当前主题整份进库；来源是库条目则覆盖它，来源是默认则新建。
- 导出：主题库里指定一条（含默认）写成 JSON，内容是合成后的完整主题。
- 插件看到 `scheme()` 与用户选择一致，`onChange` 在换主题或换明暗（含跟随系统时的系统切换）时触发。
- 设置窗口：`color-scheme` 跟随 `data-scheme`；`select` / 数字输入 / radio / range / 按钮统一用 token 与一套全局控件样式；成功提示改用 `success` token。

## 非目标

- 主题商店、在线下载、预览缩略图。
- 按卡片或按插件单独配主题。
- 字体、间距、动画等新 token（只新增 `success` 一个颜色 token）。
- 重命名、排序、主题继承/派生链。
- 记住"上次导出到哪个文件"、文件变化跟踪。
- 面板窗口、添加卡片抽屉、宠物右键菜单的视觉重构（下一轮；本轮只保证它们继续跟着主题变色）。
- 把主题写进插件目录或让插件提供主题。

## 反目标

- 主题 JSON 不得能注入任意 CSS：只认 17 个白名单 token（14 色 + 3 圆角），未知 key 忽略并给 warning。
- 不得为了导入去扫描用户磁盘目录或读任意路径：只读写文件对话框返回的那一个文件。
- 不得把默认主题复制进设置文件当作数据源（`default.json` 仍是唯一来源）。

## 语义（关键决定）

- **默认主题**：内置 `default.json`，卡片墙第一张，不可删、不可覆盖。
- **主题库**：`general.themes`。导入的条目存**原样 token**（允许只写一部分）；保存进来的条目是**完整快照**。
- **应用 T**：`currentTheme` = 默认主题全量 ← T 覆盖。T 没写的 token 回到默认值，而不是留在上一套上。
- **当前主题**：只有一份，存在 `general.currentTheme`（完整快照）；`null` 表示与默认一致。
- **编辑**：改 `currentTheme` 的某个 scheme/token，并置 `themeDirty = true`；`themeId` 仍记来源。
- **修改标记**：`general.themeDirty` 是唯一的"有未保存修改"标志。编辑置真；应用、导入、保存置假。
- **保存**（配色区右上，`themeDirty` 为真才可点）：
  - 来源是默认（`themeId === 'default'` 或 `currentTheme === null`）：新建条目，`id = custom-<n>`（库内最大序号 + 1），名字由用户填（默认「我的主题」，重名拒绝）。
  - 来源是库条目：覆盖那一条（`id`/`name` 用用户填的新名字），不新增。
  - 保存后 `themeId` 指向该条目，`currentTheme` 存完整快照，`themeDirty = false`。
- **导出**（卡片右键）：把该卡对应的**合成结果**（默认打底 + 覆盖）写成 JSON，文件名默认 `<name>.json`。导出默认主题时 `id` 改写为 `custom-default`、名字加「（自定义）」，保证再导入不会被"id 不能叫 default"挡下。
- **删除**（卡片右键，默认禁用）：删的是当前来源时，`currentTheme` 保留、`themeId` 回 `default`、`themeDirty = true`（提示"配色已保留，来源改为默认"）；删其它条目不影响当前。
- **导入**：解析校验后入列并立即应用；同 `id` 覆盖旧条目并确认；非法文件不改任何状态。
- **切换卡片或导入前**若 `themeDirty` 为真，先确认"当前修改未保存，继续会覆盖"。

## 数据模型

`Settings.general` 增补三个字段（`themeId` 保留，语义收窄为"来源 id"）：

```ts
themeId: string             // 'default' 或库条目 id
themes: ThemeFile[]         // 主题库：导入的原样 token / 保存的完整快照
currentTheme: ThemeFile | null // 当前主题完整快照；null = 与默认一致
themeDirty: boolean         // 有未保存的修改
```

默认值 `themes: []`、`currentTheme: null`、`themeDirty: false`。旧设置缺字段由 `mergeSettings` 补齐，不升 `$version`。

主题文件形状不变，`colors` 新增 `success`：

```json
{
  "$version": 1,
  "id": "com.example.midnight",
  "name": "午夜",
  "shape": { "radius-md": "10px" },
  "schemes": {
    "light": { "colors": { "primary": "#...", "success": "#..." } },
    "dark": { "colors": { "primary": "#...", "success": "#..." } }
  }
}
```

## 模块划分

| 文件 | 责任 |
| --- | --- |
| `src/theme/tokens.ts`（新） | `COLOR_TOKENS`（14，含 `success`）、`SHAPE_TOKENS`（3）、显示名表 |
| `src/theme/library.ts`（新，纯函数） | `currentOf` / `effectiveOf` / `applyTheme` / `updateToken` / `resetToken` / `resetAll` / `saveCurrent` / `deleteTheme` / `importTheme` / `exportOf` / `serializeTheme` / `themeSlug` |
| `src/theme/compile.ts` | 保持"缺的补默认"；按白名单过滤颜色与 shape；新增严格解析 `parseThemeFile(raw, opts)` |
| `src/theme/scheme.ts`（新） | 模块级 scheme 订阅：`subscribeScheme(cb)`、`notifyScheme(scheme)` |
| `src/theme/runtime.ts` | 应用对象改为 `currentOf(general)`；用"scheme + 全部变量"的签名判断是否真变了，变了才通知；`colorMode === 'system'` 时监听 `matchMedia` |
| `src/lib/card-context.ts` | `theme.scheme()` 读 `documentElement.dataset.scheme`（缺失再回 `matchMedia`）；`onChange` 订阅 `subscribeScheme` |
| `src/windows/settings/ThemePane.vue`（新） | 卡片墙、右键菜单、保存、导入卡、明暗、配色编辑 |
| `src/windows/settings/SettingsPage.vue` | 新增"主题"页签（通用 → 主题 → 宠物 → 功能面板 → 插件 → 关于） |
| `src/windows/settings/GeneralPane.vue` | 移走"主题/明暗"两行 |
| `src/services/theme-admin.ts`（新） | 包 `theme_import` / `theme_export`：参数校验、取消返回 null、错误转中文 |
| `src/styles/controls.css`（新） | 全局 `color-scheme` 与 `.dp-select` / `.dp-input` / `.dp-number` / `.dp-radio` / `.dp-range` / `.dp-btn` 样式 |
| `src-tauri/src/theme_file.rs`（新） | `theme_import`（打开对话框读 ≤256 KB）与 `theme_export`（保存对话框写文件），都必须是 `#[tauri::command(async)]` |

Rust 命令注册进 `src-tauri/src/lib.rs` 的 `generate_handler!`。

## 界面

```
设置 › 主题

┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌ ─ ─ ─ ─ ─ ─ ┐
│ ███ ███ ██ ██│  │ ███ ███ ██ ██│  │ ███ ███ ██ ██│     ＋ 导入      │
│ ███ ███ ██ ██│  │ ███ ███ ██ ██│  │ ███ ███ ██ ██│     JSON…        │
│ 默认     ✓   │  │ 午夜          │  │ 我的主题   ●  │  └ ─ ─ ─ ─ ─ ─ ┘
└──────────────┘  └──────────────┘  └──────────────┘

明暗      (跟随系统)  (浅色)  (深色)

配色      [ 浅色 | 深色 ]      [保存到主题库]   [整套恢复默认]
          名称 [ 我的主题 ] [确定] [取消]        ← 点"保存"后原地展开

  primary                  ■  [ #0B57D0 ]   ↺
  on-primary               ■  [ #FFFFFF ]   ↺
  …
  radius-sm                   [ 8px  ]      ↺
```

- 卡片：两排色块，上排取浅色方案的 `primary`/`surface`/`surface-container-high`/`on-surface`/`error`，下排取深色方案的同一组；色值取"默认打底 + 该条覆盖"后的结果。名字在色块下；当前生效的加描边 + ✓；`themeDirty` 时当前卡片名字旁一个圆点。
- 卡片左键 = 应用；`themeDirty` 时先 `window.confirm`。
- 卡片右键 = 自绘菜单（绝对定位，点空白关闭）：`导出…`、`删除`。默认主题的"删除"置灰。
- 导入卡固定最后：虚线边框，点击走 `theme_import`；成功后多一张卡并立即应用。
- 保存按钮在配色区标题右侧；`themeDirty` 为假时禁用；点击展开名称行，确定后按「语义」入库；重名在行内报错。
- 颜色行 = `<input type="color">` + hex 文本框，失焦/回车提交；非法值标红不落盘。非 hex 的导入值（`rgb(…)`、`red`）：色块禁用、文本框只读，提示"用 hex 覆盖或 ↩ 恢复默认"。
- 圆角行 = 文本框，接受 `8px`，纯数字补 `px`，拒绝负数/非数字。
- 单 token 的 ↺ 取默认主题值；"整套恢复默认"把 `currentTheme` 置空、`themeId` 回 `default`、`themeDirty = false`。
- 所有结果（保存/导入/导出/失败）是主题页内联一行提示，不弹系统对话框（删除确认除外）。

## 设置页统一

- `controls.css` 在 `tokens.css` 之后全局引入：`:root { color-scheme: light }`、`:root[data-scheme='dark'] { color-scheme: dark }`；`.dp-select`（`appearance: none` + 自绘箭头 + token 边框/底色/圆角）、`.dp-input`、`.dp-number`（隐藏原生 spinner）、`.dp-radio`、`.dp-range`、`.dp-btn`（含 `.is-danger`）。
- 各设置页删掉自己的 `.select`/`select`/`input[type='number']` 规则，改用上面的类；不再出现 `appearance` 之外的重复写法定制。
- `#2c7a4b` 换成 `var(--dp-color-success)`。
- `success` 进 `default.json`（浅色 `#2E6B45`、深色 `#7FD0A0`）与 `tokens.css` 兜底值；插件文档的 token 清单同步为 17 个。

## 约束

- token 白名单：`primary`、`on-primary`、`surface`、`on-surface`、`on-surface-variant`、`surface-container-lowest`、`surface-container-low`、`surface-container`、`surface-container-high`、`surface-container-highest`、`outline`、`outline-variant`、`error`、`success`；圆角 `radius-sm`、`radius-md`、`radius-lg`。未知 key 丢弃。
- 主题 `id` 只允许 `[A-Za-z0-9._-]`、非空、不等于 `default`；导入缺 `id` 时用文件名规范化，仍为空则报错。
- 单文件上限 256 KB；导入只接受 `.json`，导出默认文件名 `<name>.json`。
- 主题值必须是字符串；导入不校验颜色格式，设置页编辑只接受 `#rgb`/`#rrggbb`。
- 保存时名称不能与库内其它条目重复（含默认主题名）。
- 所有写入走 `useSettings.update`，保证"先落界面、失败回滚、广播"。

## 失败与降级

| 情况 | 行为 |
| --- | --- |
| 导入解析失败 / 不是对象 | 内联报错，状态不变 |
| 导入 id 非法或等于 `default` | 内联报错，状态不变 |
| 导入 id 与库内已有条目重复 | 覆盖那一条并确认 |
| 导入文件超过 256 KB | 内联报错，状态不变 |
| 取消选择/保存 | 什么都不发生 |
| 导出写盘失败 | 内联报错，库与当前主题不变 |
| 保存重名 | 名称行内报错，不落盘 |
| `themeId` 指向不存在的条目 | 按默认处理 + console warning |
| `currentTheme` 结构损坏 | 回落默认 + warning |
| 设置落盘失败 | `useSettings` 回滚界面，页内显示"保存失败" |

## 测试

1. `src/theme/library.test.ts`：应用部分主题后其它 token 回默认；编辑只改指定 scheme/token 并置脏；单 token 恢复取默认；整套恢复清空；保存覆盖库条目 / 来源是默认时新建且 id 递增；重名拒绝；删除当前来源保留配色并置脏；导入同 id 覆盖；`exportOf` 对默认改写 id；`serializeTheme` 往返可再导入。
2. `src/theme/compile.test.ts`：白名单过滤（含 `success` 保留、未知丢弃）；严格解析各报错分支。
3. `src/services/settings.test.ts`：旧设置缺三个新字段时补齐。
4. `src/theme/runtime.test.ts`：同一 scheme 换主题仍通知；无关设置不通知；`colorMode = system` 时系统明暗切换重新应用。
5. `src/lib/card-context.test.ts`：`scheme()` 跟随 `dataset.scheme`；强制切换明暗时 `onChange` 触发。
6. `src/services/theme-admin.test.ts`：取消返回 null；错误转中文。
7. `src-tauri/src/theme_file.rs`：读/写超限拒绝、非 json 拒绝、取消返回 None、两个命令都是 `async`（源码守门）。
8. 回归：`pnpm test`、`cargo test --manifest-path src-tauri/Cargo.toml`、`pnpm exec vue-tsc --noEmit`、`pnpm build`。

## 交给构建者

- `ThemePane.vue` 的排版类名、是否拆 `ThemeCard.vue` / `ThemeColorRow.vue`。
- token 显示名与分组；右键菜单的具体样式。
- 严格解析错误与保存重名的中文措辞。
- Rust 返回结构体字段名、对话框过滤器写法。
- `controls.css` 里各控件的具体高度/内边距（用现有页面值取一致即可）。

## 风险

- 颜色输入每改一次就写盘（无防抖）：用 `change` 事件与失焦/回车提交控制写盘次数。
- 卡片墙在窄窗口下两列会挤；用 `auto-fill minmax(160px, 1fr)`。
- `themeId` 语义从"选中主题"变成"来源主题"，旧设置里存过不存在的 id 时行为不变（回落默认）。
- 新增 `success` 会让已有主题文件少一个 token，按"缺的补默认"自动填，不需要迁移。
