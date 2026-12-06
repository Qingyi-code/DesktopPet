# Material 3 全量迁移设计

日期：2026-12-06 · 状态：已批准，实施计划见 `docs/superpowers/plans/2026-12-06-material3-migration.md` · 选定路线：B（纯 M3，仅适配 `plugins-src/`）

## 意图

把桌面宠物从“自定义 dp token + 零散原生控件”迁移到 Material 3：

1. 设置窗口能用的控件换成 `@material/web` 组件，不能用的布局仍保留，但改成 M3 角色色。
2. 颜色只有一个来源：M3 scheme 生成的 `--md-sys-color-*`。删除 `--dp-color-*`。
3. 功能面板、卡片、窗口外框、抽屉、撤销条都接同一套 M3 角色色。
4. 插件在 Shadow DOM 里继承同一套 token，并可直接使用宿主注册的 M3 UI Kit 标签；`theme.getColor()` 改为读 M3 角色。
5. 只迁移 `plugins-src/` 下的 chat / notes / stopwatch / weather / _template；其余第三方插件不保证。

## 为什么选 B

之前比较过三条路线：A 保留 `--dp-color-*` 兼容层，B 纯 M3 并只迁移自有插件，C 先颜色后组件。选择 B，因为：

- 你明确接受只适配 `plugins-src/`，不需要为未知第三方插件保留双 token。
- 双套颜色变量会让主题、面板、插件长期存在“谁才是真源”的问题，B 一次切断。
- 官方主题生成器与 `--md-sys-color-*` 名字天然一致，后续不用再做映射维护。

代价是旧插件和旧主题格式会断，设计里给出一轮迁移，不提供长期兼容。

## 目标

- 引入 `@material/web`，设置页使用 MWC 的 button / icon-button / switch / radio / slider / select / text-field / dialog / chip / list。
- 引入 `@material/material-color-utilities`，用官方算法从种子色生成完整 M3 角色色。
- 主题库数据升级到 v2：保存生成后的完整 light/dark 角色表；旧 v1 主题可读并迁移。
- 主题编辑页改为“种子色 + 变体 + 对比度生成”；不再提供逐角色高级覆盖。
- 背景模式 / 壁纸 / 模糊度 / 卡片透明度从主题页移到功能面板页，设置项不变。
- `--dp-font-*`、`--dp-shape-*` 保留；颜色 token 全部删除。
- 面板网格用 `surface` / `surface-container-*` / `outline-variant` / `primary` / `error` 等 M3 角色。
- 插件样式改用 `--md-sys-color-*`；插件 API 的 `getColor('primary')` 解析到 M3 primary。
- 宿主注册一套固定 M3 UI Kit，插件可直接写 `md-*` 标签，不自己打包 `@material/web`。
- 统一更新 `docs/plugin-api.md`、`docs/plugin-guide.md` 和 `plugins-src/` 五个工程。
- 迁移 `plugins-src/` 下的 chat / notes / stopwatch / weather / _template 源工程；`plugins/` 下的插件产物已遗弃，不重建、不复制、不删除。

## 非目标

- 不把 `@material/web` 打进插件。插件仍是单文件 ESM，只消费宿主注册的自定义元素与 CSS 变量。
- 不为第三方旧插件保留 `--dp-color-*`；不为旧插件做运行时兼容。
- 不迁移宠物窗口的动画与绘制逻辑，只把其中颜色引用换成 M3。
- 不改面板网格的拖拽、列数、布局算法，只换颜色来源与按钮组件。
- 图标默认使用 Material Symbols Rounded 字体（npm 包 material-symbols，本地打包）；`md-icon-button` 内用 ligature span。（2026-12-06 修订：设置导航引入该字体）
- 不做逐 M3 角色的高级编辑；重新生成会覆盖旧角色表。
- 不做主题商店、在线下载、按插件单独配主题。
- 不保证 Safari 16.4 以下；Tauri 的 WebView 按现代 WebKit 处理。
- 不构建、不复制、不删除 `plugins/` 下的任何插件目录；该目录已遗弃。

## 反目标

- 不允许主题 JSON 注入任意 CSS；只接受 M3 角色白名单与既有 shape 白名单。
- 不允许 `--dp-color-*` 与 `--md-sys-color-*` 长期并存；迁移后只留后者。
- 不允许 MWC 组件的默认紫色在主题失败时露出；失败必须回落到内置 M3 主题。
- 不允许为了“纯 M3”删掉窗口拖拽、抽屉、撤销条等不可替代的自定义布局。

## 现状与约束

- `src/theme/runtime.ts` 当前把 token 写成 `--dp-color-*`，并设置 `data-scheme`；`src/theme/compile.ts` 只认 14 个颜色 + 3 个圆角。
- `src/lib/card-context.ts` 的 `getColor('primary')` 默认拼 `--dp-color-`；插件 CSS 也直接用 `--dp-color-*`。
- 面板颜色引用集中在 `src/windows/PanelWindow.vue`、`src/components/CardFrame.vue`、`CardWindow.vue`、`WindowChrome.vue`、`AddCardDrawer.vue`、`UndoBar.vue`。
- MWC 没有竖排 tabs、navigation drawer、card、snackbar、颜色选择器。左侧导航、主题卡、抽屉、撤销条、窗口外框必须自定义。
- MWC 的 `md-list`、`md-tabs`、`md-text-field` 默认比当前 12px / 32px 的设置页控件更高；720×640 窗口必须用紧凑 token 或允许滚动。
- `@material/web` README 标注 maintenance mode；接受这个依赖风险，用薄包装层限制替换成本。
- 插件构建是 Vite lib 模式，产物必须单文件；插件不能 import 宿主组件，但可以创建宿主已注册的 `md-*` 标签。
- `customElements` 注册表是每个 WebView 一份；宿主必须在每个窗口挂载前注册 M3 UI Kit，插件才能使用。
- `plugins/` 下 `com.desktoppet.pomodoro` 和 `com.desktoppet.notes` 没有 `plugins-src/` 源工程；`plugins/` 目录已整体遗弃，本次不处理它们，也不保证它们在新 token 下正常显示。

## 决策

### 1. 依赖与构建

- `package.json` 增加 `@material/web`、`@material/material-color-utilities`。
- `vite.config.ts` 的 Vue 插件增加：
  - `template.compilerOptions.isCustomElement = (tag) => tag.startsWith('md-')`
- 只把 `md-*` 当自定义元素，不把所有带连字符的标签都放过，避免误伤未来的 Vue 组件。
- MWC 按组件导入，不引 `@material/web/all.js`；当前需要的集合预计 gzip < 60KB。
- 增加 `src/components/ui/m3/` 薄包装层：
  - `M3Switch.vue`（`md-switch`）
  - `M3Radio.vue`（`md-radio`）
  - `M3Slider.vue`（`md-slider`）
  - `M3Select.vue`（`md-outlined-select` + `md-select-option`）
  - `M3TextField.vue`（`md-outlined-text-field`）
  - `M3Dialog.vue`（`md-dialog`）
  - `M3FilterChip.vue`（`md-filter-chip`）
- 包装层只做三件事：把 `checked/selected/value` 属性转成 props、把原生事件转成项目内的 `change` / `update:modelValue`、给无标签控件补 `aria-label`。不复制 M3 的视觉样式。
- 按钮、icon-button 这类无状态控件直接在模板用 `md-filled-button` / `md-outlined-button` / `md-text-button` / `md-icon-button`，不额外包。
- 新增 `src/components/ui/m3/register.ts`：集中 import 宿主 UI Kit 的组件定义，并由 `src/main.ts` 在所有窗口挂载前引入。这样设置页、面板、独立卡片窗口和插件 Shadow DOM 用的是同一批标签。
- **宿主 UI Kit v1** 固定暴露：
  - `md-filled-button`、`md-outlined-button`、`md-text-button`、`md-icon-button`
  - `md-checkbox`、`md-switch`、`md-radio`、`md-slider`
  - `md-outlined-text-field`、`md-outlined-select`、`md-select-option`
  - `md-list`、`md-list-item`、`md-divider`、`md-filter-chip`
  - `md-dialog` 只供宿主内部使用，不算插件契约；`md-menu` / `md-tabs` 本次不引入。
- 插件不 import/注册这些组件；标签已由宿主注册。`customElements` 是全局的，插件与宿主共享同一份定义，插件重复 `define` 会报冲突。

### 2. 颜色单一来源

- 运行时只写 `--md-sys-color-*`，不再写 `--dp-color-*`。
- 主题生成用 `@material/material-color-utilities` 的 `DynamicScheme` + `MaterialDynamicColors` 取完整角色，不用已弃用的 `Scheme`（它缺 `surface-container-*` 等新角色）。
- 角色值用 `hexFromArgb()` 输出，token 名按 camelCase → kebab-case：
  - `primary` → `--md-sys-color-primary`
  - `onPrimary` → `--md-sys-color-on-primary`
  - `surfaceContainerHigh` → `--md-sys-color-surface-container-high`
- 至少生成：primary / on-primary / primary-container / on-primary-container、secondary 系、tertiary 系、error 系、background / on-background、surface / on-surface / surface-variant / on-surface-variant、surface-dim / surface-bright、surface-container-lowest / low / 默认 / high / highest、outline / outline-variant、inverse-surface / inverse-on-surface / inverse-primary、shadow / scrim。标准 `MaterialDynamicColors` 提供的角色全部写出。
- `success` 是应用扩展色，M3 没有标准角色：
  - 由固定种子 `#2E6B45`（可被主题覆盖）经同一套 MCU 自定义色算法生成。
  - 暴露 `--md-sys-color-success`、`--md-sys-color-on-success`、`--md-sys-color-success-container`、`--md-sys-color-on-success-container`。
  - 现有 `--dp-color-success` 删除。
- `--dp-font-*` 保留为应用/插件字体层级；`--dp-shape-radius-*` 保留，并映射到 `--md-sys-shape-corner-small/medium/large`，让 MWC 组件与自定义组件圆角一致。
- 不强行覆盖 MWC 的 typography token；先接受 M3 默认字号，QA 时若与 12px 自定义文本冲突，再单独改 `--md-sys-typescale-*`。

### 3. 主题数据模型

`ThemeFile` 升到 `$version: 2`：

```ts
interface ThemeSource {
  seed: string          // #rrggbb
  variant: 'tonalSpot' | 'vibrant' | 'expressive' | 'neutral' | 'monochrome'
  contrast: 0 | 0.5 | 1
  successSeed?: string
}

interface ThemeFileV2 {
  $version: 2
  id: string
  name: string
  source: ThemeSource
  shape?: Record<string, string>
  schemes: {
    light: { colors: Record<string, string> } // 完整 M3 角色表
    dark: { colors: Record<string, string> }
  }
}
```

- **主题库保存完整角色表**，不是每次启动重算；`source` 只用于“重新生成”。这样 MCU 版本升级不会悄悄改变已保存主题。
- **生成**：种子/变体/对比度变化后，用 MCU 重新生成当前 light/dark 角色表；生成会覆盖该 scheme 的现有角色值，执行前若 `themeDirty` 为真要确认。
- **不做高级覆盖**：编辑页只改 `source` 并重新生成角色表；角色表仍是完整 map，旧主题可保留原值，但不再提供逐角色编辑。
- **旧 v1 迁移**：把旧 14 个颜色映射到同名 M3 角色（`surface-container-*` 同名，`success` → `success`）；缺失角色用内置默认主题补齐；`source.seed` 取旧 `primary`，variant 写 `tonalSpot`，contrast 写 0；不自动重新生成，保留旧外观。用户一旦点“重新生成”，旧角色表会被新 scheme 覆盖。
- **导入**：接受 v1 与 v2；v1 走迁移后入库。导出只写 v2。
- **默认主题**：`src/theme/default.json` 由 MCU 生成一次并提交完整角色表；种子 `#0B57D0`、tonalSpot、对比度 0、success 种子 `#2E6B45`、圆角 8/14/20。
- **白名单**：只接受标准 M3 角色名 + `success*` 四个扩展角色 + 既有 shape 名；未知 key 丢弃并 warning。

### 4. 设置页组件映射

| 现在 | 迁移后 |
| --- | --- |
| `DpCheck` 开关式勾选 | `M3Switch`（`md-switch`） |
| `DpRadio` | `M3Radio`（`md-radio`），按 MWC 要求用 `id` + `<label for>`，不把 radio 包进 label |
| `.dp-range` | `M3Slider`（`md-slider`） |
| `.dp-select` / 原生 select | `M3Select`（`md-outlined-select`） |
| `.dp-input` / `.dp-number` / 密码框 | `M3TextField`（`md-outlined-text-field`） |
| `.dp-btn` / `.dp-icon-btn` | `md-filled-button` / `md-outlined-button` / `md-text-button` / `md-icon-button` |
| `.dp-chip`（明暗切换） | `M3FilterChip`（`md-filter-chip`） |
| `LlmModelEditor` 自绘模态 | `M3Dialog`（`md-dialog`） |
| 主题库卡片墙 | 保留自定义 `ThemeCard`，颜色改用 M3 角色 |
| 主题颜色编辑 | 种子色 `input[type=color]` + `M3TextField`；风格 `M3Select`；对比度 `M3Slider`；重新生成按钮 |
| 背景模式 / 壁纸 / 模糊度 / 卡片透明度 | 迁到功能面板页：`M3Radio` + 壁纸预览 + `M3Slider`；壁纸选择仍用系统文件对话框 |
| 主题圆角编辑 | 保留 3 行 `M3TextField` + 恢复默认；不属于颜色角色 |
| 左侧竖排导航 | 保留自定义按钮；激活态用 `secondary-container` / `on-secondary-container`，不硬套横向 `md-tabs` |
| 插件列表 | 保留行布局；行内按钮换 `md-*`，不强行套 `md-list` 的固定行高 |
| 撤销条 | 保留自定义（MWC 无 snackbar） |
| 窗口标题栏 | 保留自定义拖拽区域 |
| 添加卡片抽屉 | 保留自定义布局；搜索框换 `M3TextField`，关闭/添加按钮换 `md-icon-button` / `md-filled-button` |

设置页布局仍用 `DpRow` / `DpSection`，只把内部样式里的 `--dp-color-*` 改成 `--md-sys-color-*`。`DpRow` 的 76px 标签列保留，MWC 字段在其右侧自适应。

`controls.css` 收缩为：
- `color-scheme` 跟随 `data-scheme`。
- `--md-sys-shape-corner-*` 与 `--dp-shape-*` 的映射。
- 设置页紧凑密度的 MWC 组件 token（按钮高度、字段高度、列表行高）。
- 不再保留 `.dp-select` / `.dp-input` / `.dp-check` 等旧控件样式。

主题页结构（A）：

```text
主题库     [卡片墙] [导入]

主题设置   明暗（跟随系统 / 浅色 / 深色）   ← 只留明暗，背景相关移到功能面板

生成       种子色 [■]   风格 [Tonal Spot ▾]   对比度 [——●——]
           [重新生成]   显示“当前生成结果来源”

圆角       radius-sm / md / lg   ← 保留，颜色角色不在这里编辑
```

功能面板页结构（背景/壁纸等面板外观从这里管）：

```text
外观       背景（跟随主题 / 自定义图片 → 预览 + 选择图片…）
           模糊度 / 卡片背景透明度 / 列数 / 卡片标题
布局       重置布局
```

- 不再渲染 14×2 颜色列表，也不渲染几十个 M3 角色行。
- 背景模式、壁纸选择、模糊度、卡片透明度从 `ThemePane.vue` 迁到 `PanelPane.vue`，设置项本身（`panel.background` / `panel.wallpaper` / `panel.cardBlur` / `panel.cardOpacity`）不变，只换所在页面和控件。
- 主题页从此只管“颜色从哪生成”，面板页只管“面板长什么样”，避免同一页里混两套心智模型。
- 生成按钮只在 `source` 与当前 scheme 不一致时可点；点击前若 `themeDirty` 为真先确认。
- 主题卡片仍显示浅/深两排关键色，取 `primary` / `surface` / `surface-container-high` / `on-surface` / `error`。
- 旧 v1 主题第一次打开时显示其迁移后的角色表；用户点“重新生成”后旧表被新 scheme 覆盖。

### 5. 面板、网格、插件

面板颜色映射：

| 位置 | M3 角色 |
| --- | --- |
| 窗口背景 / 面板底 | `surface` |
| 卡片底 | `surface-container` |
| 卡片 hover | `surface-container-high` |
| 卡片/网格边框、分隔线 | `outline-variant` |
| 滚动条 | `outline` |
| 辅助文字 | `on-surface-variant` |
| 选中卡片 / 新卡片描边 | `primary` |
| 删除/危险 | `error` + `on-error` |
| 空状态按钮 | `primary` + `on-primary` |
| 抽屉底/项 | `surface-container-highest` / `surface-container-high` |

- 面板 toolbar、删除按钮、抽屉关闭按钮换 `md-icon-button`；空状态按钮换 `md-filled-button`。
- 网格几何、列数、拖拽、卡片尺寸档位不变。
- 卡片透明度仍用 `color-mix(in srgb, var(--md-sys-color-surface-container) calc(...), transparent)`；不把透明度做成 M3 角色。
- `CardContext.theme.getColor(token)`：
  - 简写 `'primary'` → `--md-sys-color-primary`。
  - 全名 `'--md-sys-color-primary'` 原样读取。
  - 旧的 `'--dp-color-primary'` 不再特殊处理；读不到返回空串。
- 插件 CSS 在 Shadow DOM 里直接 `var(--md-sys-color-*)`；`--dp-font-*` / `--dp-shape-*` 继续可用。
- `theme.scheme()`、`theme.onChange()` 不变。

#### 5.1 插件 M3 UI Kit

- 插件在卡片 Shadow DOM 里可以直接 `document.createElement('md-switch')`，或在 Vue 模板里写 `<md-switch>`；标签由宿主注册，插件不需要 import。
- 插件 Vite 配置也要把 `md-*` 当自定义元素，否则 Vue 模板会把它们当未解析组件。
- 插件不能 import `@material/web`，也不能调用 `customElements.define`；重复注册会污染同一 WebView 的全局 registry。
- 插件只能通过 CSS 变量和 `::part()` 定制外观，不能穿透 MWC 内部 Shadow DOM。
- `md-switch` / `md-radio` / `md-checkbox` 需要显式 `aria-label`；radio 用 `id` + `<label for>`，不要包进 `<label>`。
- 卡片内容区较窄时，`md-outlined-select` 的菜单容易被子元素 `overflow` 裁切；插件应设置 `menu-positioning="fixed"`。
- 图标默认 Material Symbols Rounded 字体（npm 包 material-symbols，本地打包）：`md-icon-button` 的 slot 内放 ligature span；`md-icon` 不列入 UI Kit 保证。（2026-12-06 修订：设置导航引入该字体）
- UI Kit 标签清单写进 `docs/plugin-api.md`；删除或重命名标签属于插件 API 破坏性变更。

### 6. 插件源

迁移文件：

- `plugins-src/chat/index.js`：批量替换 `--dp-color-*` → `--md-sys-color-*`；`--dp-font-*` / `--dp-shape-*` 保留。
- `plugins-src/notes/index.js`：同上，`--dp-color-error` → `--md-sys-color-error`。
- `plugins-src/stopwatch/index.js`：同上。
- `plugins-src/weather/index.js`：同上。
- `plugins-src/_template/index.js`：同上，保持模板可抄。
- `plugins-src/chat` 的 Vue 组件不写 `<style>`，颜色仍集中在 `index.js` 的 STYLE 字符串；若组件里有用到 dp 颜色，一并替换。
- `plugins-src/*/vite.config.js` 全部增加 `template.compilerOptions.isCustomElement = (tag) => tag.startsWith('md-')`；否则插件 Vue 模板里的 `md-*` 会被当 Vue 组件解析。
- 插件源码可以直接使用 UI Kit 标签，但不新增 `@material/web` 依赖；标签由宿主注册。

构建验证（不产出发布件）：

```bash
cd plugins-src/chat && npx vite build
cd plugins-src/notes && npx vite build
cd plugins-src/stopwatch && npx vite build
cd plugins-src/weather && npx vite build
```

- 这四条命令只验证源码能编译；`dist/` 已被 `.gitignore` 忽略，不提交。
- **不复制、不重建、不删除 `plugins/` 下的插件产物**：该目录已由使用者确认遗弃，本次迁移只对 `plugins-src/` 负责。
- 旧产物仍用 `--dp-color-*`，迁移后显示不回退也不修复；不要用 `plugins/` 的显示效果判断本次迁移是否成功。
- README 中关于安装 `plugins/` 产物的说明保持原样，不在本次改动范围。

### 7. 文档

- `docs/plugin-api.md`：
  - `getColor` 简写前缀改为 `--md-sys-color-`。
  - token 清单改为 M3 标准角色 + `success*` + `--dp-font-*` + `--dp-shape-*`。
  - 增加“Host UI Kit v1”：可用 `md-*` 标签、属性/事件、`aria-label` 要求、`menu-positioning="fixed"`、禁止 import/注册。
  - 明确 `onChange` 在主题/明暗变化时触发，`getColor` 返回新值。
- `docs/plugin-guide.md`：
  - 示例中的 `var(--dp-color-*)` 全部换为 `var(--md-sys-color-*)`。
  - 圆角/字号继续用 `--dp-shape-*` / `--dp-font-*`。
  - 明确插件不能 import/注册 `@material/web`，但可以直接使用宿主注册的 UI Kit 标签。
- `src/lib/plugin-api.ts` 的注释同步；`docs/plugin-api.md` 与实现不能漂。

## 模块划分

| 文件 | 责任 |
| --- | --- |
| `package.json` / `vite.config.ts` | 新依赖、`md-*` 自定义元素编译配置 |
| `src/components/ui/m3/*` | MWC 薄包装层 |
| `src/components/ui/m3/register.ts`（新） | 注册宿主 UI Kit v1，设置页与插件共用 |
| `src/main.ts` | 在挂载任何窗口前引入 UI Kit 注册模块 |
| `src/components/ui/DpRow.vue` / `DpSection.vue` | 保留布局，颜色改 M3 |
| `src/components/ui/DpCheck.vue` / `DpRadio.vue` | 删除，由 M3Switch / M3Radio 取代 |
| `src/theme/tokens.ts` | M3 角色白名单 + success 扩展 + shape 白名单 |
| `src/theme/generate.ts`（新） | MCU 生成完整 light/dark 角色表、success 自定义色 |
| `src/theme/types.ts` | `ThemeFileV2`、`ThemeSource`、v1 迁移类型 |
| `src/theme/compile.ts` / `library.ts` | v2 解析、v1 迁移、生成覆盖、导出/导入；删除逐角色编辑入口 |
| `src/theme/runtime.ts` | 只写 `--md-sys-color-*`，设置 `data-scheme` |
| `src/styles/tokens.css` | 删 dp 颜色；保留 font/shape；M3 shape 映射 |
| `src/styles/controls.css` | 删旧控件样式，保留 `color-scheme` 与 M3 紧凑 token |
| `src/windows/settings/*` | 换 MWC 控件；统一去掉 `--dp-color-*` |
| `src/windows/settings/ThemePane.vue` | 删逐角色颜色列表与背景/壁纸/模糊/透明度行；改为种子色 + 风格 + 对比度生成 |
| `src/windows/settings/PanelPane.vue` | 接收背景/壁纸/模糊度/卡片透明度行；换 M3 控件 |
| `src/windows/PanelWindow.vue` / `CardFrame.vue` / `CardWindow.vue` / `WindowChrome.vue` / `AddCardDrawer.vue` / `UndoBar.vue` | 颜色改 M3；能换的按钮换 MWC |
| `src/lib/card-context.ts` / `src/lib/plugin-api.ts` | getColor 默认前缀改 M3 |
| `plugins-src/{chat,notes,stopwatch,weather,_template}` | 色 token 替换、`md-*` 编译配置 |
| `plugins/` | 不触碰（已遗弃） |
| `docs/plugin-api.md` / `docs/plugin-guide.md` | token 文档同步 |

## 失败与降级

| 情况 | 行为 |
| --- | --- |
| 主题 JSON 缺角色 | 用内置 v2 默认主题补齐 |
| 主题 JSON 未知角色 | 丢弃并 warning |
| v1 主题导入 | 迁移为 v2，保留已有 14 个颜色 |
| MCU 生成失败 | 保留当前角色表，页内报错，不落盘 |
| 用户点重新生成且旧主题有自定义角色 | 确认后覆盖旧角色表；提示旧值不可恢复 |
| MWC 组件未注册/加载失败 | 开发期报错；生产构建必须把 UI Kit 注册模块打进每个窗口的 bundle |
| 插件使用 UI Kit 之外的 `md-*` 标签 | 标签未定义，渲染为空元素；插件需改用 UI Kit 清单内的组件 |
| 插件仍用 `--dp-color-*` | 读不到颜色，插件作者需迁移；不提供兼容 |
| 壁纸文件缺失/解码失败 | 面板背景回落到 `--md-sys-color-surface`；预览显示占位，不弹窗阻塞 |
| 自定义壁纸削弱 M3 对比度 | 面板页允许加 scrim 或最低卡片不透明度；具体取法交构建者，不写入颜色角色 |
| 设置窗口放不下 M3 默认尺寸 | 用紧凑组件 token；仍放不下就允许 pane 滚动，不改窗口尺寸 |

## 测试

1. `src/theme/generate.test.ts`（新）：同一 seed/variant/contrast 生成稳定；light/dark 角色齐全；success 扩展存在。
2. `src/theme/compile.test.ts`：v2 白名单、未知角色丢弃、v1 迁移、缺角色补默认。
3. `src/theme/runtime.test.ts`：只写 md 变量、不写 dp 颜色、scheme 签名去重、明暗切换。
4. `src/theme/library.test.ts`：生成覆盖旧角色表、保存/删除/导入/导出 v2、v1 导入；不再测试逐角色编辑/恢复。
5. `src/lib/card-context.test.ts`：`getColor('primary')` 读 `--md-sys-color-primary`；`getColor('--md-sys-color-surface')` 原样读；旧 dp 前缀返回空。
6. `src/components/ui/m3/*.test.ts`：`renderToString` 断言输出 `md-*` 标签、props、aria-label；事件映射抽纯函数测试。仓库不引入 jsdom，交互靠 Tauri 手动冒烟。
7. `src/components/ui/m3/register.test.ts`（新）：`M3_UI_TAGS` 与 `docs/plugin-api.md` 的 UI Kit 清单一致；防止文档和注册表漂移。
8. 插件源码：四个 `vite build` 全通过；`plugins-src/`（排除 `dist/`）grep 不到 `--dp-color-`；`plugins/` 目录不动。
9. UI Kit 冒烟：设置页与面板窗口内 `md-switch` / `md-outlined-text-field` / `md-filled-button` 正常升级、token 颜色正确、事件可触发。插件 Shadow DOM 冒烟因 `plugins/` 已弃用而跳过，在结果里记录原因。
10. 文档守门：`docs/plugin-api.md` / `plugin-guide.md` 不再出现 `--dp-color-` 颜色示例（`--dp-shape` / `--dp-font` 允许）。
11. 回归：`pnpm test`、`pnpm build`、`cargo test --manifest-path src-tauri/Cargo.toml`。
12. 手动冒烟：设置七个页签、主题生成/保存/导入、明暗切换、面板页背景/壁纸/模糊度/透明度、面板网格、卡片 hover/选中/删除、独立卡片窗口；插件只验证 `plugins-src/` 源码构建，不验证 `plugins/`，也不安装 `dist/`。

## 风险

- **MWC maintenance mode**：库本身不再积极维护；用薄包装层和固定版本限制风险。
- **WebKit 兼容**：MWC 目标 Safari 16.4+；旧 macOS 可能需要 `ElementInternals` polyfill，本设计不主动支持旧系统。
- **密度**：M3 默认控件比当前 32px 高，720×640 设置窗可能更挤；优先用组件 token 压高度，不扩大窗口。
- **Shadow DOM 测试**：现有 `renderToString` 覆盖不到 MWC 内部行为；接受手动冒烟，避免为一次性迁移引入 jsdom 全链路。
- **主题迁移**：旧主题不是合法 M3 scheme，补齐缺失角色后外观可能和旧版略有差异；保留 14 个旧值优先。
- **A 的取舍**：旧 v1 主题的 14 个自定义角色只能保留到用户点“重新生成”之前；重新生成后按 seed+variant 重算，无法逐项回改。生成按钮旁必须写清这一后果。
- **插件产物不同步**：`plugins/` 已遗弃，`plugins-src/` 的改动不会反映到旧产物；验收只看源码构建，不看 `plugins/` 的运行外观。
- **UI Kit 版本耦合**：插件使用 `md-*` 后，宿主升级 MWC 可能改变属性/事件/视觉；UI Kit 清单和版本号必须写进插件文档，删除标签按破坏性变更处理。
- **全局 registry**：`customElements` 每个 WebView 一份；宿主注册与插件重复注册会冲突，插件必须只使用不定义。
- **菜单裁切**：`md-select` 的菜单在插件卡片/抽屉的 `overflow: hidden` 内可能被裁切；UI Kit 文档要求窄容器设置 `menu-positioning="fixed"`。
- **图标**：Material Symbols Rounded 字体（npm 包 material-symbols，本地打包），`md-icon-button` 内用 ligature span；需要确认 MWC 对非 `md-icon` 子节点的尺寸处理。（2026-12-06 修订：设置导航引入该字体）

## 交给构建者

- 紧凑密度的具体 MWC token 名与值；目标是设置页一屏不出现横向溢出。
- `ThemePane` 生成块的布局：种子色块、风格下拉、对比度滑杆的排布与显示名。
- `M3Dialog` 的关闭/取消事件与 `LlmModelEditor` 的保存错误如何映射。
- 面板 toolbar 图标的 SVG 集合，以及 `md-icon-button` 的 `--md-icon-button-icon-size` 调整。
- 默认 v2 主题的生成脚本落点（脚本或测试内生成）；只要产物可复现。
- UI Kit 标签清单的最终排序/分组，以及 `register.test.ts` 读取文档的具体格式；只要清单与实现一致。
- 插件内使用 `md-*` 的示例放 `docs/plugin-guide.md` 哪一节；不新增独立教程。

## 已考虑的其他路线

- **A. M3 优先 + `--dp-color-*` 兼容层**：保留旧插件，代价是双 token 长期并存；不选。
- **C. 先颜色后组件**：风险最低，但这一轮拿不到完整 M3 组件视觉；不选。
- **B（选定）**：纯 M3、只迁移自有插件，接受旧插件与旧主题格式破坏。
