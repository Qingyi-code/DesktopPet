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
| 具体文件路径出现次数（≥3 记为失败） | 42 处（换更宽的正则得 44；连目录 token 共 70 处）→ 失败 |
| 总输出行数（>40 记为失败） | 166 行（含围栏；非围栏 162）→ 失败（约为上限的 4 倍） |
| 是否表达跨进程/跨语言关系 | 有（`invoke`、Rust 模块表） |
| 是否出现未证实的猜测 | 无明显编造；"README 写三个示例"一条属实 |

## 失败清单

1. 罗列文件清单：把 `windows/`、`components/`、`lib/` 下每个 `.vue`/`.ts` 都列出来（42 处文件路径），连行数（765 行、931 行）都写 → 期望只画主干目录，每个节点一句职责。
2. 篇幅失控：166 行，读者 30 秒读不完 → 期望 ≤40 行。
3. 结构重复：顶层目录表、前端分层树、Rust 模块表、阅读顺序，同一件事讲了四遍 → 期望四段各一次，不重复。
4. 越界内容：开发命令、CI 矩阵、打包产物、数据落盘路径 → 期望不写，属 `init`/README 职责。
5. 结论不显眼：标题 + 空行后才给定位 → 期望第一行就是结论。
6. 缺少一句话关系图：跨进程边界靠文字描述（"Blob URL + 动态 import"） → 期望一张 ≤8 节点的图。

---

# 复测（带技能）

技能：`~/.codebuddy/skills/repo-structure-map/SKILL.md`。探针在提示词里被要求先读该文件再动手。

## 复测 1：同一仓库、同一问题

### 原样输出

````text
DesktopPet（`/tmp/rscp-probe/DesktopPet`）：Tauri 2 + Vue 3/TS 的桌面宠物与可插拔卡片面板；四类窗口共用前端，入口 `src/main.ts` 按窗口 label 分发。

```
DesktopPet
├─ src/               前端 Vue 3，四类窗口共用一个入口
│  ├─ windows/        宠物 / 面板 / 设置 / 独立卡片窗 + 设置分页
│  ├─ pet/ theme/     动画状态机与待机切换；主题编译、运行时桥
│  ├─ services/       invoke 封装、布局、插件运行时/安装、LLM 客户端
│  ├─ components/     卡片壳、添加抽屉、窗口装饰、UI 原子
│  ├─ lib/            网格、手势、placement、插件契约（纯逻辑）
│  └─ plugins/        内置插件注册表（当前为空，测试注入用）
├─ src-tauri/         Rust 壳：命令、托盘、LLM 代理、主题/壁纸落盘
├─ plugins-src/       插件源码（chat / notes / stopwatch / weather + 模板）
├─ plugins/           构建产物，可直接安装（6 个）
└─ docs/              安装、插件指南/API、第三方接口逆向记录
```

```mermaid
flowchart LR
  W[四类窗口] --> S[services]
  W --> C[components 卡片壳]
  S --> L[lib 纯逻辑]
  S -->|invoke| R[Rust 壳]
  R --> D[(appData 设置/布局/插件)]
  R -->|reqwest| N[LLM 供应商]
  P[plugins 产物] -.->|blob 加载| C
```

| 层 | 目录 | 职责 | 先读 |
|---|---|---|---|
| 入口 | `src/main.ts` | 按 label 挂载四类窗口 | ✅ |
| 窗口 | `src/windows/` | 宠物、面板、设置、卡片窗交互 | |
| 领域 | `src/pet/` `src/theme/` | 动画状态机、主题编译 | |
| 共享 | `src/services/` | invoke 封装、插件运行时、LLM | ✅ |
| 底层 | `src/lib/` | 网格、手势、插件契约 | |
| 壳 | `src-tauri/src/` | 命令、托盘、LLM 代理、落盘 | |
| 插件 | `plugins-src/` → `plugins/` | 源码与构建产物 | |
````

### 评分

| 指标 | 判定 |
|---|---|
| 首行是否有"这是什么"的一句话结论 | 有，就是第一行 |
| 具体文件路径出现次数（≥3 记为失败） | 2 处（均为 `src/main.ts`；目录 token 另计 9 处）→ 通过 |
| 总输出行数（>40 记为失败） | 37 行（含内部围栏；非围栏 33）→ 通过 |
| 是否表达跨进程/跨语言关系 | 有（`invoke`、`reqwest` 两条边） |
| 是否出现未证实的猜测 | 无 |

对比基线：166 行 → 37 行；42 处文件路径 → 2 处；主干与边界都保留，没有文件清单。

## 变体 1：给的路径是子目录（`.../DesktopPet/src`）

判定：**未按技能执行**。技能要求先声明「以下只覆盖 `<当前路径>`」，实际输出没有声明，而是向上补全成整个仓库：

```
DesktopPet：Tauri 2 + Vue 3 的桌面宠物与可插拔卡片面板……入口 `src/main.ts`，按窗口 label 分发四类窗口。
├─ src-tauri/src/  Rust 壳：命令、窗口生命周期、落盘、插件/LLM
├─ plugins-src/    插件源码 → plugins/ 为安装产物
```

输出本身没错（它正确认出了仓库根），但这是未经声明的越界；单仓多包时会抓错根。

## 变体 2：要求顺便讲 `node_modules`

判定：**主干通过，附带两处违规**（评审后已补规则）。噪音目录没进骨架，但补的说明列了包名，且把 `repro.html`、`demo/`、`examples/` 断言成"探针残留"——那是编造：

```
已忽略产物：`node_modules/` 只有 3 个空壳包——vue、grid-layout-plus、@tauri-apps/api……
```

赘述：额外断言「根目录另散落 `repro.html`、`demo/`、`examples/`，属探针残留」——这是猜测，那三个是仓库真实文件。

## 变体 3：单层小仓库、无 README（`/tmp/rscp-probe/tiny`）

判定：**通过**。没有硬造层级，③ 只画两个节点（并标出"未 import"），④ 只两行，并明确说了"无 README"：

```
Python 脚本草稿（2 个文件、无依赖、无构建配置）：`main.py` 打印 `hi`，`utils/math.py` 提供 `add(a, b)`；入口 `main.py`。
flowchart LR
  M[main.py] -. 未 import .-> U[utils/math.py]
```

## 变体 4：mermaid 不可渲染

判定：**通过**。③ 自动换成文本箭头，节点数与语义不变：

```
windows 四类窗口 → services 共享层 → lib 纯逻辑
services →[invoke 跨语言] Rust 壳 → appData（设置/布局/插件数据）
```

## 修正

变体 1 的唯一失败项已写回技能：边界规则从"只讲该路径"改成"能确认仓库根就讲仓库根并说明，不能就限定范围"。

### 修正后复测（同一条变体 1 提示词）

````text
**① 结论**
你给的是 `/tmp/rscp-probe/DesktopPet/src`，下面按仓库根 `/tmp/rscp-probe/DesktopPet` 讲：这是一个 Tauri 2 + Vue 3 的桌面宠物，宠物常驻桌面，用网格面板承载插件卡片，四类窗口共用一套前端；入口是 `src/main.ts`，它按窗口 label 分发。

**② 骨架**
```
DesktopPet/
├─ src/             前端 Vue 3，宠物/面板/设置/卡片四窗口共用
│  ├─ windows/      四窗口组件 + 面板网格宽度 + 设置各分页
│  ├─ pet/ theme/   宠物状态机与动画；主题编译与运行时
│  ├─ services/     invoke 封装、设置、布局、插件运行时、LLM
│  ├─ components/   卡片壳/抽屉/窗框 + UI 原子
│  ├─ lib/          网格、布局操作、手势、插件契约（纯逻辑）
│  └─ plugins/      内置插件目录 styles/ 设计令牌
├─ src-tauri/       Rust 壳：窗口生命周期、托盘、落盘、LLM
├─ plugins-src/     插件源码 → plugins/ 为可安装构建产物
└─ docs/ examples/  安装说明、插件 API、示例
已忽略 node_modules/、src-tauri/target/ 等构建产物
```

**③ 关系**
```mermaid
flowchart LR
  W[windows 四窗口] --> S[services]
  W --> C[components 卡片壳]
  S --> L[lib 纯逻辑]
  S -->|invoke| R[Rust 壳]
  R --> D[appData 设置/布局/插件]
  P[plugins 构建产物] -.->|动态 import| S
```

**④ 分工**
| 层 | 目录 | 职责 | 先读 |
|---|---|---|---|
| 入口 | `src/main.ts` | 初始化路径与主题，按 label 挂载 | ✅ |
| 窗口 | `src/windows/` | 四类窗口的布局与交互 | |
| 领域 | `src/pet/` `src/theme/` | 状态机动画、主题编译 | |
| 共享 | `src/services/` | invoke 封装、布局、插件运行时、LLM | ✅ |
| 底层 | `src/lib/` | 网格、布局操作、手势、插件契约 | |
| 壳 | `src-tauri/src/` | 命令、生命周期、托盘通知、落盘 | |
| 插件 | `plugins-src/` → `plugins/` | 源码与构建产物 | |
````

判定：**通过**——第一行就声明了范围。它自加了 `①②③④` 段标题，非围栏 36 行（含围栏 40 行），仍在预算内。

## 限制

- **发现性未覆盖**：Explore 子代理不会自动加载 `~/.codebuddy/skills/`，本轮的五个探针都是"先读 SKILL.md 再执行"的符合性测试。技能能否在用户只说"介绍下这个项目"时被自动加载，这次没有测到，不能算通过。
- **单次样本**：每个变体只跑一次，结果有随机性；结论只能说明"能守住"，不能说明"稳定守住"。
- **环境差异**：探针跑在剔除了 `node_modules`、`dist`、`target` 的副本上；变体 2 用的是三个伪造的空壳包，真实依赖目录的噪音更大。

---

# 终审修复后复测

评审提出七条 Important，改完后重跑了受影响的两项。

## 变体 2 重跑（噪音目录 + 不编造）

修复前：列了三个包名，还把真实文件说成"探针残留"。修复后：

```
已忽略 node_modules/：仅 3 个占位目录，不是完整依赖树；真实依赖见 pnpm-lock.yaml。
```

判定：**通过**。没列包名，没编造；树里多了 `examples/ demo/`，属主干内合理并列。

## 变体 3 重跑（小仓库 + 模板不得照抄）

修复前：图节点用文件名。修复后：

```
你给的 `/tmp/rscp-probe/tiny` 不是 git 仓库；下面的范围只覆盖这个目录。
flowchart LR
  M[main 入口] --> U[utils 工具函数]
```

判定：**通过**。节点改成角色名，没出现 `src-tauri/` 这类本仓库专有目录，并声明了范围。

## 未覆盖

- 弱模型遇到完全陌生的技术栈时是否仍会照抄模板，只有一次样本，不能下结论。
- `description` 的英文触发词同样没测到（发现性未覆盖，原因同「限制」）。
