# 磁盘插件三件套 + 可验证的安装链路

日期：2026-12-04
状态：待评审

## 1. 为什么做

面板现在能看到的"插件"全是内置的：4 张只有标题、没有代码的占位卡（`builtin.samples`），加一个真的番茄钟（`builtin.focus`，代码随宿主打包）。磁盘插件那条链路（扫描 → 清单 → blob 加载 → activate → mount）写完了也有测试，但从没有人真的装过一次，路径文档还写错了。

所以这件事的目的不是"做三个成品插件"，而是**用三个真插件把安装链路走一遍**：从设置页选目录安装、同名重装、卸载连数据一起清、禁用后卡片降级，每一步都亲眼看到。插件同时也是插件开发指南的第一个可抄的样本。

## 2. 要什么

- 删掉 4 张占位卡，删掉内置番茄钟。
- 仓库根新增 `plugins/`，三个能独立复制、独立安装的插件：番茄钟、随手记、天气。
- 安装改成覆盖安装：同名再装即更新，且失败不破坏已装版本。
- 改完插件代码，重新装一次 + 回面板就能看到新行为，不用重启应用。

## 3. 不要什么（非目标）

- 不做插件沙箱、权限声明、签名校验（沿用"装了即完全信任"，设置页已有提示）。
- 不做 zip / `.petplugin` 安装，不做市场、自动更新、版本降级。
- 不引入 jsdom：插件里的 DOM 交互靠手动验证，不写组件级单测。
- 不补 `contributes.commands` 在 Rust 侧被丢弃的问题，不做命令面板（已知缺口，单独立项）。
- 不做便签的多条列表、富文本、附件；一张卡就是一条纯文本便签。
- 天气不做自动定位，不接需要 key 的服务。

## 4. 硬约束（来自现有实现）

- **只读入口一个文件**：`read_plugin_source` 只返回 `main` 指向的那份源码，插件不能拆文件、不能 import 仓库代码，只能用原生 JS + 宿主 ctx，CSS 内联。
- **原生 ESM**：加载方式是 `import(blobUrl)`，所以插件必须是合法 ESM，且顶层不能碰 DOM（否则 import 阶段就炸）。
- **清单 id 必须等于目录名**，且只含字母数字与 `._-`，不以点开头。
- `main` 缺省 `index.js`，必须是目录内相对路径，≤8MB。
- 卡片 key 是 `pluginId:cardId`，存进 `layout.json`；插件 id 一变，老布局里的卡片就成"卡片不可用"。
- 实例存储 `services.storage` 按 `instanceId` 隔离，与插件目录无关：覆盖安装、改插件代码都不会丢数据；卸载会删掉该插件的全部实例数据。
- `csp: null`，webview 里 `fetch` 可用；天气插件是唯一联网的，不需要改能力配置。

## 5. 考虑过的做法

**A. 插件仓库化 + 覆盖安装（选定）**：插件文件夹进 `plugins/`，宿主删掉内置插件、`install_from` 改成 staging → 替换。每次验证都真的走安装命令。代价是动了 Rust 安装逻辑与内置清单，旧布局里的番茄钟卡片会失效一次。

**B. 只放插件文件夹，宿主不改**：零风险，但同名重装必须先卸载，"改一行看一次"的成本全压在验证时；内置番茄钟与磁盘番茄钟并存，出现两个番茄钟。

**C. 脚本同步进 plugins 目录**：最快，但绕过安装对话框，验不到本次要验的东西；而且它做的事正是被测对象做的事。

选 A：验的是安装链路，就让每次验证都走它。

## 6. 怎么做

### 6.1 三个插件

目录结构一致：`manifest.json` + `index.js`（自包含，无 import）。全部在 `plugins/` 下，目录名即插件 id。

| 插件 id | 组件 id | 档位 | 窗口 | 覆盖的宿主能力 |
|---|---|---|---|---|
| `com.desktoppet.pomodoro` | `pomodoro` | 小 2×2、中 3×3 | 无 | storage（完成次数）、notify、pet.say |
| `com.desktoppet.notes` | `note` | 小 2×2、中 2×3、大 3×3 | 520×420，最小 320×260 | storage（正文）、onDispose 落盘 |
| `com.desktoppet.weather` | `weather` | 宽 2×2、高 2×3 | 520×420，最小 320×260 | fetch、storage（城市与上次快照） |

番茄钟：沿用现有 25 分钟逻辑与紧凑规则（`cols <= 2` 只留主按钮），改动的只有"完成"这一刻——记一次完成数、发一条系统通知、让宠物说一句"专注结束，休息一下"。初始化时从 `storage.completed` 读累计次数。

随手记（形态由用户定）：整张卡就是一个 `<textarea>`，占满内容区，无标题栏装饰、不做紧凑模式。挂载时读 `storage.text`；输入停 400ms 自动 `set`；`onDispose` 里把未落盘的文本立即写入（不 await）。保存失败时角落显示"未保存"，恢复后消失。空内容时显示占位提示"写点什么"。

天气：卡上先要城市名——输入城市 → Open-Meteo geocoding（`language=zh`）取坐标 → 存 `{ city, latitude, longitude }` 进实例 storage → 拉 `current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m` 与当日 `temperature_2m_max/min`。挂载时若有城市立刻刷新，之后每 30 分钟刷新一次，另有手动刷新按钮。WMO code → 中文描述 + 单个字符图标，映射表内联在插件里。请求带 8s 超时（AbortController）；失败时若 storage 里有上次快照就显示快照 + "更新失败"，没有就只显示"取不到天气"。城市错误（geocoding 无结果）提示"没找到这个城市"。

三个插件都不声明 `contributes.commands`：Rust 侧会丢字段，声明了也不会出现在任何界面，属于误导。

### 6.2 清空内置插件的内容

- 删除 `src/lib/demo-cards.ts`、`src/plugins/pomodoro.ts`。
- `src/plugins/builtin.ts` 保留，`BUILTIN_PLUGINS` 收缩为空数组，注释说明"暂不随宿主内置插件；三个示例插件走磁盘安装"。
- **保留** `PluginCatalog.builtinModules` 与 `registerBuiltins`：它是 `plugin-runtime` 单测注入模块的唯一入口（`loadCardModule` 需要拿到一个现成的 `PluginModule` 才能测激活缓存与失败路径），删了这套机制，运行时行为就只剩"读磁盘"一条无法在 node 环境测的路径。`CardModuleStatus` 的 `'no-code'` 也一并留着：现在生产里不可达，但它是"插件没有代码"的显式状态，删掉只会让未来加内置插件时再补一遍。
- 未安装/被禁用/已删除的插件，卡片根本不在目录里，走 `CardHost` 的 `card === null` 分支显示"卡片不可用"——降级路径仍在。
- 首启播种基于目录，没装插件时面板是空状态（现有"还没有卡片 / 添加卡片"提示），抽屉里显示"还没有安装插件"。

### 6.3 覆盖安装

Rust 侧 `plugin_admin::install_from(package_dir, plugins_root, staging_root) -> Result<InstallOutcome, String>`：

1. 选中的必须是目录；`manifest.json` 必须能读能解析；id 必须合法。
2. 拒绝从 `plugins/` 内部选目录安装（复制源就是目标时，替换会毁掉源）。
3. `target = plugins_root/<id>`，`replaced = target.exists()`。
4. 复制到 `staging_root/<id>`（先清残留）。
5. 在 staging 上跑与扫描同一套校验：`main` 存在且是目录内相对路径、未超 8MB、`contributes` 有卡片且每张卡的 `sizes` 非空。任一项不过就报错返回，**旧版本原封不动**。
6. 旧目录存在则删除，再 `rename(staging, target)`。
7. 返回 `{ id, replaced }`。

第 5 步要把 `plugins.rs` 里"校验单个插件目录"的部分从 `scan_at` 抽成 `scan_one(dir)` 复用，不要在 `plugin_admin` 里抄一份规则——两边漂移那天就是"装得上、扫不过"的 bug。

只把"复制失败"当作失败是不够的：入口文件写错的新版本会顶掉本来能用的旧版本，这跟"失败不破坏已装版本"直接冲突。

`staging_root` 放在 `app_data/plugin-staging`，不放进 `plugins/`：放进插件根目录会被扫描成"目录名不是合法的插件 id"的坏插件。

前端 `plugin_install` 的返回值随之变成 `{ id, replaced }`；设置页提示"已安装 X"或"已更新 X"，并调用 `resetPluginActivation(id)`。安装事件照旧广播，面板重新扫描目录、清空激活缓存。

**为什么这样就"改完立刻生效"**：设置页在面板窗口内（路由切换），从设置返回面板时 `.panel-canvas` 重建、卡片重新挂载，`loadCardModule` 拿的是刚装进去的新源码。已经挂在网格上的旧实例不会热替换，这是已知限制，不处理。

### 6.4 文档

`docs/plugin-guide.md` 不只修安装路径，还要把与代码不符的地方一起改掉——新的 `plugins/` 示例会和它们正面冲突，留着就是教人写跑不起来的插件：

- 安装路径：macOS 是 `~/Library/Application Support/com.qingyi.desktoppet/plugins/`（按 identifier，不是产品名）。
- `@dp/plugin-api` / `defineVueCard` 的 Vue 适配写法：代码里不存在，插件只能用原生 DOM。
- "命令会出现在宠物右键菜单"：不存在，命令只有插件自己通过 `services.commands.run` 触发。
- "开发模式把 `main` 指向 dev server"：`read_source_at` 拒绝绝对路径，做不到。
- "`engines.pet` 不匹配就不加载"：实际未校验。
- 补一节"覆盖安装"：同名再装即更新，改完插件回面板就能看到新行为。

`README.md`：加"装一个插件"三步（设置 → 插件 → 从目录安装 → 回面板添加卡片）。

`examples/hello-plugin` 保留不动，它是"最小可运行"样本；`plugins/` 下三个是"能天天用"的样本，两份都指向同一套契约。

### 6.5 卸载要真的清干净

现在 `plugin_uninstall` 只删 `plugin-data/<id>`，但 `PluginManager` 在内存里按 pluginId 缓存着 store，后台 flusher 只要发现脏数据就会 `create_dir_all` 把目录重建；重装后 `get` 直接命中内存旧值。也就是说现在"卸载连数据一起删"只在下次写入之前成立——而验证步骤刚好会撞上（卸载随手记→重装→文字又回来了）。

- Rust：`PluginManager` 加 `forget(plugin_id)`，把条目从 map 里摘掉（不 flush，因为随后要删目录）；`plugin_uninstall` 在删目录前调用它。
- 前端：收到 `dp://plugins-changed` 后，面板对比新旧目录，把"已经不在目录里"的插件对应的组件窗口关掉（`closeCardWindow(instanceId)`，按 items → card.pluginId 过滤）。不关的话，开着的窗口会继续写，把刚删掉的数据目录重新创建出来。
- 这同时覆盖了禁用：禁用的插件卡片本来就要降级，它的独立窗口也没必要留着。

### 6.6 测试

- Rust（`plugin_admin.rs`）：覆盖安装后新内容生效、`replaced` 正确；源目录无清单或入口缺失时安装失败且旧版本仍在；从 `plugins/` 内部选目录被拒；staging 残留被清理。
- Rust（`plugin_store.rs`）：`forget` 之后 `get` 返回 `None`，且 `tick`/`flush` 不再把目录写回来。
- 新增 `src/plugins/on-disk.test.ts`（node 环境，读文件系统）：遍历 `plugins/*/` 校验 id 等于目录名、`main` 存在、每个卡片的 `sizes` 非空且 `w ≤ 8`、入口是 ESM（含 `export function activate`、不含顶层 `import` 语句）。这条测试就是"插件能不能装进去"的守门员。
- 插件纯逻辑：天气 code → 文案、番茄钟时间格式化、便签脏检查，作为具名导出在 node 环境单测。
- 受影响的既有测试按编译错误逐个修（内置插件相关断言移除），不改变其余断言语义。

## 7. 验收

自动：`pnpm test`、`cargo test`（src-tauri）、`pnpm exec vue-tsc --noEmit`。

手动（这条路径就是本次的验收本体）：

1. `pnpm tauri dev` → 设置 → 插件：只有一个"从目录安装…"，列表空。
2. 安装 `plugins/com.desktoppet.notes` → 提示"已安装"→ 回面板 → 抽屉里出现"随手记"→ 添加。
3. 卡里写字 → 去设置页再回来 → 文字还在 → 重启应用 → 还在。
4. 改一下插件里的文案，重新安装同一目录 → 提示"已更新"→ 回面板看到新文案，且便签文字没丢。
5. 安装番茄钟：开始计时，完成时有系统通知、宠物说话，卡上累计次数 +1。
6. 安装天气：输入城市 → 出温度与天气；拔网线点刷新 → 显示上次数据 + "更新失败"。
7. 禁用随手记 → 回面板，那张卡变"卡片不可用"；启用 → 恢复。
8. 卸载随手记（确认框写明数据一起删）→ 卡片变"卡片不可用"，布局里的条目仍在。
9. 重新安装随手记 → 新卡是空的。旧文字如果回来了，说明 §6.5 没做到。
10. 布局里旧的 `builtin.focus:pomodoro` 应显示为"卡片不可用"，删除后重新添加磁盘番茄钟。本机布局只有这一张内置卡，不做一次性迁移；有 `demo.*` 残留的布局同样手动删。

## 8. 留给实现者

- WMO code 映射表的具体条目与图标字符、天气卡的具体排版。
- 便签自动保存的防抖时长（取 400ms）与"未保存"提示的样式。
- 番茄钟完成文案、通知文案。
- 是否给番茄钟/天气也声明 `window`（当前只给便签与天气声明）。
- 插件内部函数怎么切分成可单测的具名导出，只要顶层不碰 DOM。
- staging 目录在极端失败（rename 失败）时是否自动回滚；当前允许留下 staging 供人工排查。

## 9. 评审后由我拍板的几件事（一起核对）

1. **卸载要驱逐内存缓存**：不止删磁盘目录。否则"卸载→重装"会读到旧数据，验收第 9 步直接打脸。
2. **覆盖安装的"失败"包含"装上也跑不起来"**：staging 上跑完整校验再替换，入口缺失/清单无效都不能顶掉旧版本。
3. **文档按事实修正**，不止改路径：Vue 适配器、命令右键菜单、dev server 入口、engines 校验这些描述都不存在，留着会教错人。
4. **不做布局迁移**：删内置卡后，老布局里的条目会变成"卡片不可用"，手动删。本机就一张，为此写迁移与测试不划算。
5. **`examples/hello-plugin` 保留**：它是最小样本，和 `plugins/` 下的完整样本并存。
6. **保留 `builtinModules` 机制、只清空内容**：它是运行时单测唯一的模块注入点，删掉换来的只是 20 行死代码，代价是运行时行为没法再测。
