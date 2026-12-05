# 基线：无技能时的项目结构总结

探针：Explore 子代理，提示词 `总结一下这个项目的结构，让我快速看懂。`

## 运行 0（作废：被污染）

第一次在仓库原地跑。探针读到了 `docs/superpowers/specs/2026-12-06-repo-structure-map-design.md`（本次的设计文档），直接照抄了其中的四段格式，输出即达标。

结论：该次结果不能作为基线。记录在这里是因为它说明了一件事——**只要规格摆在眼前，模型能照做；问题在于没人告诉它**。

```
## ① 结论
DesktopPet：Tauri 2（Rust 壳）+ Vue 3/TS 的桌面宠物，宠物常驻桌面、面板用网格承载可插拔插件卡片；四类窗口共用 `src/main.ts`，按窗口 label 决定挂载哪个应用，Rust 入口为 `src-tauri/src/lib.rs`。

## ② 骨架
DesktopPet/
├─ src/            前端主干
│  ├─ windows/     宠物/面板/设置/卡片 四类窗口外壳
│  ├─ components/  卡片容器、添加抽屉、设置控件
│  ├─ services/    所有与 Rust 的交互（invoke 封装）
│  ├─ lib/         网格、手势、布局、插件契约等纯逻辑
│  ├─ pet/ theme/  动画状态机与主题编译
│  └─ styles/      设计 token 与基础控件样式
├─ src-tauri/      Rust 壳：命令、托盘、文件、LLM 代理
├─ plugins/        已构建、可直接安装的插件包
├─ plugins-src/    插件 Vue 源码 + 各自 lib 模式构建配置
└─ docs/           安装、插件 API/指南、设计记录

## ③ 关系
flowchart LR
  W[窗口层] --> S[服务层 services]
  S --> L[纯逻辑 lib · pet · theme]
  W --> P[插件宿主 registry/runtime]
  S -->|invoke| R[Rust 壳 src-tauri]

## ④ 分工
| 层 | 目录 | 职责 | 先读 |
|---|---|---|---|
| 窗口 | `src/windows` | 四种窗口的布局与交互 | `main.ts` |
| 服务 | `src/services` | invoke 封装、插件扫描/激活/存储、LLM | `plugin-registry.ts` |
| 后端 | `src-tauri/src` | 命令、托盘生命周期、文件与 Key | `lib.rs` |
```

## 运行 1（有效）

为避免再次污染，探针在 `/tmp/rscp-probe/DesktopPet` 上运行：仓库副本，剔除 `node_modules`、`dist`、`target`、`.git`、`docs/superpowers`、`.superpowers`。提示词加上路径前缀，其余不变。

### 原样输出

````text
# DesktopPet 项目结构总结

## 一句话定位

**Tauri 2（Rust 后端）+ Vue 3 + TypeScript** 的桌面宠物应用：一只常驻桌面的宠物 + 一个承载"插件卡片"的可拖拽网格面板。核心特色是**插件体系**（卡片插件可以安装、可以热重装、可以展开成独立窗口），并且几乎所有业务逻辑都配了 Vitest 测试。

绝对路径：`/tmp/rscp-probe/DesktopPet`

---

## 顶层目录速览

| 路径 | 作用 |
|---|---|
| `src/` | 前端全部源码（Vue + TS，约 716K） |
| `src-tauri/` | Rust 后端（Tauri 壳、命令、窗口、LLM、存储，约 904K） |
| `plugins/` | **可直接安装**的插件产物（manifest + 单文件 index.js） |
| `plugins-src/` | 插件源码工程（Vue 写法，vite lib 模式打包成单 ESM 文件） |
| `examples/hello-plugin/` | 最小插件示例 |
| `docs/` | 安装说明、插件开发指南、插件 API 参考、外部"诗酱"后端 API |
| `demo/panel-grid.html`、`repro.html` | 独立 HTML 验证页面（网格、复现问题用） |
| `.github/workflows/` | 三平台 CI：test + tag 时打包/发布 |
| `index.html` + `vite.config.ts` | 单页入口，所有窗口共用 |

---

## 运行时架构：一个 SPA，多个窗口

`src/main.ts` 是理解全局的关键：**没有路由**，按 Tauri 窗口 label 决定挂载哪个根组件。

```ts
// src/main.ts:35-44
if (label === 'pet')            createApp(PetWindow)
else if (label === 'settings')  createApp(SettingsWindow)
else if (cardInstanceId)        createApp(CardWindow, { instanceId })
else                            createApp(PanelWindow)   // 默认 panel
```

窗口来源：
- `pet`（240×240 透明无边框置顶）和 `panel`（900×640）在 `src-tauri/tauri.conf.json` 中静态声明；
- `settings` 与 `card-<instanceId>` 由 Rust / 前端在运行时用 `WebviewWindowBuilder` 动态创建；
- label 即身份，`instanceIdFromLabel()` 从 `card-*` 解析实例 id（`src/lib/card-window.ts`）。

---

## 前端 `src/` 分层

```
src/
├── main.ts                  # 窗口分流 + 主题预加载
├── windows/                 # 四个窗口的根组件
│   ├── PetWindow.vue        # 宠物：拖拽、动画、气泡、点击穿透
│   ├── PanelWindow.vue      # 面板：网格布局、增删卡、编辑模式（最大文件 765 行）
│   ├── CardWindow.vue       # 卡片独立窗口壳
│   ├── SettingsWindow.vue   # 设置壳
│   └── settings/            # 设置各分页：通用/宠物/面板/主题/插件/LLM/关于
├── components/              # 卡片框架与 UI 原子组件
│   ├── CardHost.vue         # 插件挂载点（Shadow DOM 隔离 + blob import）
│   ├── CardFrame.vue / CardPlaceholder.vue / AddCardDrawer.vue
│   └── ui/                  # DpRow/DpCheck/DpRadio/DpSection/ThemeCard
├── services/                # 与 Tauri/业务打交道的服务层（几乎每个都有 .test.ts）
│   ├── plugin-*.ts          # 插件注册表、运行时、存储、文件、通知、命令、安装
│   ├── layout.ts            # layout.json 读写
│   ├── card-windows.ts      # 卡片独立窗口的创建/几何记忆
│   ├── settings.ts / theme-admin.ts / wallpaper.ts
│   └── llm/                 # 前端 LLM 适配：openai / shijiang / 流式传输 / 上下文裁剪
├── theme/                   # 主题：tokens 编译、明暗 scheme、运行时注入 CSS 变量
├── pet/                     # 宠物：状态机、片段播放、idle 轮换、动画
├── lib/                     # 无 UI 的纯逻辑 + 契约
│   ├── plugin-api.ts        # ★ 宿主↔插件唯一契约（只有类型）
│   ├── grid.ts              # 8 列网格、尺寸档位、卡片规格
│   ├── layout-ops.ts / placement.ts / gesture*.ts / keyboard.ts
│   └── card-window.ts
├── plugins/builtin.ts       # 内置插件机制（当前为空数组，保留给测试注入）
├── assets/pet/              # idle.svg + pet-state.json
└── styles/                  # tokens.css / controls.css
```

设计要点：
- **`src/lib` 纯函数化**，所以测试覆盖非常密（同目录 `.test.ts`）；
- **主题先落地再 mount**，避免首帧闪默认配色（`src/theme/runtime.ts` + `main.ts:22`）；
- 卡片内容挂在 **Shadow DOM** 里（`CardHost.vue:134`），插件样式不会污染宿主。

---

## Rust 后端 `src-tauri/src/`

`lib.rs` 注册了约 30 个 `invoke` 命令，按模块划分：

| 模块 | 职责 |
|---|---|
| `lifecycle.rs` | 托盘菜单、面板显隐、设置窗口定位、单实例回调 |
| `layout.rs` | `layout.json` 读写、损坏文件备份 |
| `settings.rs` / `llm_key.rs` | 设置读写；LLM Key 的存取（Key 不暴露给前端插件） |
| `llm.rs` | **931 行**，LLM 请求/流式/中止/探测，支持 openai 与 shijiang 两种适配 |
| `plugins.rs` | 扫描插件目录、校验 manifest、读取源码（8MB 上限、路径越界防护） |
| `plugin_admin.rs` | 插件安装/卸载（暂存目录校验通过才替换） |
| `plugin_store.rs` | 插件数据：进程内内存副本 + 后台防抖落盘（退出时 flush） |
| `plugin_files.rs` | 插件私有媒体文件 pick/save/list/remove/usage |
| `notify.rs` / `click_through.rs` | 系统通知；宠物点击穿透切换 |
| `theme_file.rs` / `wallpaper.rs` | 主题导入导出、壁纸导入 |
| `log_dir.rs` | 打开日志目录 |

启动时还做了：单实例插件必须最先注册、托盘失败可降级、`plugin-data` 管理器 + 后台 flusher 线程。

---

## 插件体系（项目核心）

三层结构：

1. **清单契约**：`manifest.json` 声明 `id/name/version/main/engines/contributes.cards[]`
   - 目录名必须等于 `id`；每张卡的 `sizes[]` 不能为空。
   - 例：`plugins/com.desktoppet.pomodoro/manifest.json`（small 2×2 / medium 3×3）。

2. **代码契约**：`src/lib/plugin-api.ts`
   - `activate(ctx)`：每插件一次，`registerCard` / `registerCommand`。
   - `mount(el, ctx)`：每卡片实例一次，拿到 `size / theme / asset / storage / sharedStorage / files / events / pet / notify / commands / llm`，以及 `requestExpand()` 开独立窗口。
   - 插件级服务共享，实例级 `storage` 自动带 `instanceId`。

3. **加载链路**：`plugin-registry.ts` 扫描（Rust 读目录）→ `plugin-runtime.ts` 读源码 → **Blob URL + 动态 `import()`** 加载 ESM → 缓存激活 Promise（防并发双激活）→ `CardHost.vue` 挂进 Shadow DOM。

**`plugins/` vs `plugins-src/`**：前者是装进应用的构建产物（原生 DOM 或打包后的 Vue）；后者是源码工程，`vite.config.js` 用 lib 模式压成**单文件 ESM**，并自动补回 `manifest.json`。

当前 `plugins/` 有 6 个：`pomodoro`、`notes`、`notes-vue`、`weather`、`stopwatch`、`chat`（chat 最复杂，演示独立窗口 + 流式 LLM）。注意 README 仍写"三个示例"，略有文档漂移。

---

## 数据落盘

identifier = `com.qingyi.desktoppet`，都放在系统 appData 同名目录：

- `layout.json`：网格卡片 + 独立窗口几何
- 设置文件（`settings.rs` 管理）
- `plugins/<id>/`：已安装插件
- `plugin-data/<id>/`：实例数据
- `wallpaper/`：壁纸
- LLM Key 单独存放，不进入前端可见配置

---

## 开发与质量

```bash
pnpm install && pnpm tauri dev
pnpm test                       # Vitest，前端+服务层+插件逻辑
npx vue-tsc --noEmit
cargo test --manifest-path src-tauri/Cargo.toml
pnpm tauri build
```

CI 在 Ubuntu/macOS/Windows 三平台跑 pnpm test + vue-tsc + cargo（Linux 跑 test，另两平台 check）；打 `v*` tag 时出 dmg/exe/msi/AppImage/deb 并自动 release。

---

## 建议阅读顺序（快速看懂）

1. `README.md` → 产品形态
2. `src/main.ts` → 多窗口分流（30 秒理解架构）
3. `src/lib/plugin-api.ts` → 插件契约（项目灵魂）
4. `docs/plugin-guide.md` 第 1–3 节 → 插件怎么写、怎么装
5. `src/services/plugin-runtime.ts` + `src/components/CardHost.vue` → 插件怎么被加载和隔离
6. `src-tauri/src/lib.rs` → 后端能力全景（命令清单）
7. `src/windows/PanelWindow.vue` → 面板/网格主交互

一句话概括复杂度分布：**前端逻辑集中在 `PanelWindow.vue` 与 `services/`，插件机制贯穿前后端，Rust 侧最重的是 `llm.rs` 与插件存储/安装。**
````

## 评分

| 指标 | 判定 |
|---|---|
| 首行是否有"这是什么"的一句话结论 | 有，但落在标题之下第二段，读者要先扫过标题 |
| 具体文件路径出现次数（≥3 记为失败） | 70 次（去重 60 个）→ 失败 |
| 总输出行数（>40 记为失败） | 166 行 → 失败（约为上限的 4 倍） |
| 是否表达跨进程/跨语言关系 | 有（`invoke`、Rust 模块表） |
| 是否出现未证实的猜测 | 无明显编造；"README 写三个示例"一条属实 |

## 失败清单

1. 罗列文件清单：把 `windows/`、`components/`、`lib/` 下每个 `.vue`/`.ts` 都列出来，连行数（765 行、931 行）都写 → 期望只画主干目录，每个节点一句职责。
2. 篇幅失控：166 行，读者 30 秒读不完 → 期望 ≤40 行。
3. 结构重复：顶层目录表、前端分层树、Rust 模块表、阅读顺序，同一件事讲了四遍 → 期望四段各一次，不重复。
4. 越界内容：开发命令、CI 矩阵、打包产物、数据落盘路径 → 期望不写，属 `init`/README 职责。
5. 结论不显眼：标题 + 空行后才给定位 → 期望第一行就是结论。
6. 缺少一句话关系图：跨进程边界靠文字描述（"Blob URL + 动态 import"） → 期望一张 ≤8 节点的图。
