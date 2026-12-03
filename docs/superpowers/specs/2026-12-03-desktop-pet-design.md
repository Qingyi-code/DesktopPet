# 桌面宠物（DesktopPet）设计文档

日期：2026-12-03
状态：待批准

## 1. 意图

做一个常驻桌面的宠物应用。宠物是一个会动的小角色，点击它可以展开一个功能面板；面板里是一张张可拖拽、可调整大小的卡片，每张卡片由一个插件提供。应用本体只做宿主：管窗口、管动画、管插件的加载和卸载，以及提供少数基础服务（LLM、存储、事件、通知、宠物控制、日志）。具体功能——番茄钟、待办、天气、聊天——全部由插件带进来。

这么设计的理由是：桌宠的乐趣在于"养"和"用"两件事同时发生。如果功能都写死在本体里，它就只是又一个工具箱；如果插件能自由生长，用户会愿意长期留着它。所以插件系统是核心，不是附属品。

## 2. 目标

- 宠物窗口常驻桌面：无边框、透明、不占任务栏，可以通过状态机在不同动画间切换。
- 点击宠物打开功能面板，面板是可变长宽矩形的网格布局，用户可以自由拖拽、调整卡片大小、增删卡片。
- 第三方开发者能基于公开的插件接口开发插件，宿主动态加载，无需重新编译本体。
- 插件能调用宿主提供的基础服务，插件之间互不感知。
- 提供设置界面，覆盖通用、宠物、面板、LLM、插件五类配置。
- 主题由 JSON 定义颜色 token，用户改文件即可换肤，不需要主题编辑器。
- macOS 与 Windows 作为一等公民发布；Linux 尽力支持并明确列出降级项。

## 3. 非目标

- 不做插件市场服务端、不做插件审核、不做插件付费。第一版插件靠用户手动安装文件。
- 不做云端同步、账号体系、多设备布局同步。
- 不做原生（Rust）能力插件。插件只能是前端 JS。
- 不做 Linux 上"真正位于桌面图标之下"的层级（需要平台原生 hook）。
- 不做宠物外观定制：角色动画资源固定，主题不改变角色本身。
- 不做主题编辑器 UI：主题就是一个 JSON 文件，想改就改文件。

## 4. 反目标

以下情况即便功能"能用"也算失败：

- 插件能污染宿主界面样式或阻塞主线程，导致宠物卡顿。
- 冷启动时间随插件数量线性增长（插件必须按需加载）。
- 插件接口频繁破坏性变更，第一批插件很快就不能用了（`engines.pet` 语义化版本必须守住）。
- 透明窗口在某个平台显示黑底，用户第一眼就看到 bug。

## 5. 约束

- Tauri 2.x，Rust 后端 + 系统 WebView（macOS WKWebView / Windows WebView2 / Linux WebKitGTK）。
- 前端 Vue 3 + TypeScript + Vite。
- WebView 特性基线按 Linux WebKitGTK 2.40 保守取值：不用 bleeding-edge CSS（如 `:has()` 之外的嵌套选择器以外的实验特性需验证）、不用最新的 JS API（`Array.prototype.group` 之类需 polyfill 或避免）。
- macOS 最低 11，Windows 10 1809+（WebView2 运行时随安装包引导安装）。
- 插件产物必须是单个 ES module，不得依赖宿主打包图。

## 6. 方案取舍

记录讨论中认真考虑过、最终没有采用的方案，以及不采用的原因。

### 6.1 插件隔离：同进程 / 独立窗口 / iframe 沙箱 / WASM

- **同进程（采纳）**：插件 `import()` 进面板窗口的同一个 webview，拿到宿主给的 `ctx`。开发体验最好，能直接复用宿主的 Vue、主题变量、组件库；代价是完全信任，插件可以访问任意 Tauri 命令。适用于"先跑通生态、作者可控"的阶段。
- **独立原生窗口 + 窗口级 capability**：权限可以细到命令级，但每张卡片开一个原生窗口太重，窗口定位与网格布局互相打架。只适合独立的大功能窗口，放弃。
- **iframe 沙箱 + RPC 桥**：隔离性好、天然贴合卡片形态，但插件不能用宿主组件、拖拽时 iframe 吞 pointer 事件、调试成本高。**保留为后续演进路径**——所有基础服务调用都经过 `ctx.services` 这一层收口，将来把这一层换成 `postMessage` 传输即可，不改插件业务代码。
- **独立进程 / WASM**：对桌宠小组件不划算，插件门槛过高，放弃。

### 6.2 窗口结构：单窗口 / 双窗口

- **双窗口（采纳）**：宠物窗口（小、透明、置顶）+ 面板窗口（常规窗口，跟随定位）。宠物动画帧率稳定，面板可以使用真正的窗口交互（阴影、拖拽、记忆位置），两个 webview 各司其职。代价是内存翻倍、跨窗口通信、面板无法做"从宠物身上长出来"的形变过渡。
- **单窗口**：过渡动画更连贯、省内存，但面板展开要动态改窗口尺寸，贴边翻转、多显示器 DPI 切换全是坑，放弃。
- **组件窗口（采纳，按需）**：见 §8.1。面板仍是默认宿主，但允许单个实例“转移”到自己的原生窗口，承载详情、长列表、视频这类网格装不下的内容。只有插件显式 `requestExpand()` 时才创建，不做“每个组件默认一个”——否则内存随卡片数线性增长。

### 6.3 插件接口形态：只支持 Vue / 框架无关

- **框架无关的 `mount(el, ctx)`（采纳）**：插件自己决定用什么渲染，Vue / React / Svelte / 原生 JS 都行。宿主额外提供 `defineVueCard()` 适配器让 Vue 作者一行接入。代价是插件用不了宿主组件库，视觉统一只能靠 CSS 变量（design token）。
- **只支持 Vue 组件**：DX 最好，但把整个生态锁死在 Vue，放弃。

### 6.4 网格布局库

- **`grid-layout-plus`（采纳）**：vue-grid-layout 的 Vue 3 移植，`v-model` 绑定 `{x,y,w,h}` 数组，天然支持长短不一的矩形拼接、拖拽、缩放、碰撞压缩。
- `gridstack.js`：更成熟、维护更活跃，但 API 是命令式的，和 Vue 响应式对接要包一层。保留为 grid-layout-plus 撞到碰撞边界 bug 时的退路。
- `vue-draggable-plus` / SortableJS：得到的是"列表排序"，不是二维画布，不符合需求。

### 6.5 宠物状态机

- **自研轻量状态机 + JSON 配置（采纳）**：状态数量在十几个量级，核心逻辑是"优先级 + 可打断 + 播完回到哪个状态"，一张表能表达完。
- `xstate`：能力强，但要多暴露一层概念给插件作者，且配置迁移成本高，收益不匹配。

### 6.6 设置界面位置

- **面板窗口内的独立视图（采纳）**：设置是宿主自带界面，不是插件卡片，从面板标题栏的齿轮和托盘菜单进入。少一个窗口、少一套生命周期。
- 独立设置窗口：会和面板窗口争抢焦点，且设置里的改动大多作用于面板本身（布局重置、插件启停），放在一起更顺。

## 7. 架构总览

```
┌─────────────────────────┐        ┌──────────────────────────────┐
│  宠物窗口 pet           │        │  面板窗口 panel               │
│  - 透明 / 无边框 / 置顶  │        │  - 无边框 + 自定义标题栏       │
│  - 状态机 + 动画 clip    │◄──────►│  - 网格布局 + 插件卡片         │
│  - 点击 / 拖拽 / 右键    │ 事件   │  - 设置视图（#/settings）      │
└─────────────────────────┘        └──────────────────────────────┘
              │                                  │
              └───────────┬──────────────────────┘
                          ▼
                 ┌──────────────────┐
                 │  Rust 核心        │
                 │  - 窗口管理        │
                 │  - 插件扫描/校验   │
                 │  - 设置持久化      │
                 │  - LLM 代理        │
                 │  - 钥匙串          │
                 │  - 托盘 / 自启     │
                 └──────────────────┘
```

- 跨窗口通信一律走 Tauri 事件（`emit` / `listen`），不共享 JS 状态。
- 宠物窗口不加载任何插件。它只跑状态机和动画。
- 面板窗口按需加载插件，是**默认宿主**；组件窗口（§8.1）也能加载插件，但**同一个实例同一时刻只在一个窗口里 mount**——这是"存储可以不做并发仲裁"的前提。
- 组件窗口带来多 webview 写同一份 `data.json` 的可能，所以存储下沉到 Rust 单一副本（§8.5.2），前端只发 RPC。
- Rust 侧是唯一的"可信边界"：文件读写、密钥、网络代理、窗口控制都在这里。

## 8. 详细设计

### 8.1 窗口模型

**宠物窗口 `pet`**

- 配置：`transparent: true`、`decorations: false`、`alwaysOnTop: true`（用户可在设置里关）、`skipTaskbar: true`、`resizable: false`、`shadow: false`。
- 尺寸：两档，随设置里的缩放系数变化。默认 240×240（只放角色）；需要显示气泡时用 `setSize` 扩到 240×360，气泡占据上方 120px 的透明区域，气泡消失 300ms 后缩回。
- **扩高时必须同步把窗口 `y` 减 120**，让角色在屏幕上的位置不动。只改高度不改位置的话，锚在底部的角色会整体上移 120px，看起来像宠物突然蹦了一下。
- 气泡为什么不用第三个窗口：多一个窗口就多一套生命周期、定位同步和焦点处理，而气泡本身没有交互。为什么不用单个大窗口：透明窗口未开启点击穿透时会挡住桌面，常驻面积必须尽量小。
- **不叠加**：同时到来的多个 `say()` 排队，一条显示完再下一条，避免气泡高度反复变化导致窗口抖动。
- 拖拽：前端监听 pointerdown 后调用 `startDragging()`；松开后把位置写入设置，下次启动恢复（位置异常时回落到主显示器右下角）。
- 点击穿透：默认关闭。预留 `services`/设置项，允许用户开启"仅在角色不透明像素上响应"。**这条需要 spike 验证三平台可行性**，验证不通过就砍掉（见 §12）。
- 右键：弹出原生菜单（Tauri menu API），项为：打开面板、设置、隐藏宠物、退出。

**面板窗口 `panel`**

- 配置：`decorations: false`（自绘圆角标题栏）、`transparent: false`、`alwaysOnTop: false`、`resizable: true`、最小尺寸 720×480、默认 900×640。最小宽度 720 是算出来的：再窄，1×1 就掉到 81×81 以下，图标都放不利索，插件没法定出可用的最小尺寸（见 §8.3）。
- 显示时机：首次由点击宠物或托盘菜单触发。定位规则：若存在上次位置则恢复；否则贴到宠物所在显示器的右侧，空间不足则翻到左侧。
- 关闭行为：点关闭按钮 = 隐藏（`hide()`），不销毁，再次打开秒开。真正退出走托盘菜单或宠物右键菜单。
- **托盘建不起来时，关闭按钮降级为退出。** 托盘是唯一的正常退出入口，它失败还坚持"只隐藏"会把用户锁在一个没有出口的状态里；降级时在 stderr 写一行原因。
- 两个视图：`#/panel`（网格）与 `#/settings`（设置），通过 hash 路由切换。

**组件窗口 `card-<instanceId>`**

给网格装不下的内容（详情、长列表、视频、编辑器）一个出口。由插件事先决定要不要用，宿主不主动开。

- **触发**：组件在 `mount` 里调用 `ctx.requestExpand()`。一个实例最多一个窗口，`label` 固定为 `card-<instanceId>`；重复调用只 `setFocus()`，不重建、不叠窗。
- **配置**：`decorations: true`（用系统标题栏，用户要能关）、`resizable: true`、`skipTaskbar: false`。初始尺寸取清单里的 `contributes.cards[].window`，缺省 640×480；最小 480×360。
- **转移，不镜像**：窗口创建成功后，面板里该实例的卡片卸载并变成占位（§8.3.3）；窗口关闭时占位恢复，实例在卡片里重新 `mount`。全程同一个 `instanceId`、同一份存储、同一时刻只有一个 `mount`。
- 不做镜像的理由：卡片继续跑、窗口再 `mount` 一份，等于两个计时器、两个输入框、两条写入路径。插件作者要为"我可能有分身"写防御代码，而用户看不到任何好处。
- **不依附面板**：面板隐藏或关闭时组件窗口照常存在；应用真正退出时一起销毁。
- **位置尺寸记忆**存在 `layout.json` 的 `windows` 段（`{ [instanceId]: { x, y, width, height } }`），与网格布局互不影响。多显示器下按窗口当前所在屏恢复。
- **数量上限**：同时存在的组件窗口最多 8 个，超出的 `requestExpand()` 返回 `{ ok: false, reason: 'too-many-windows' }`，插件自己提示。不设上限会让用户开二十个 webview 把内存吃光。

**应用存在形态**

- macOS：设为 accessory 模式（`ActivationPolicy::Accessory`），没有 Dock 图标，入口只有托盘和宠物。好处是符合"桌宠"的气质；代价是激活窗口要显式 `set_focus()`，且托盘缺失时（Linux）用户找不到入口——所以 Windows 和 Linux 保留任务栏入口。
- Windows：`pet` 不占任务栏（`skipTaskbar: true`）；`panel` 占任务栏（`skipTaskbar: false`），关闭时隐藏但任务栏按钮仍在，用户点它即恢复面板。
- Linux：行为同 Windows，但托盘不可用时以任务栏按钮为准。
- 单实例：第二次启动时把已有实例的 `panel` 显示并前置；若 macOS 处于 accessory 模式，需先 `app.set_activation_policy(Regular)` 再切回，否则窗口抢不到焦点。

**系统托盘**

- 菜单：打开面板 / 显示或隐藏宠物 / 设置 / 退出。
- 托盘图标随宠物状态变化（可选，第一版固定图标）。

**单实例**：应用只允许一个实例，第二次启动时激活已有实例并打开面板。

### 8.2 宠物状态机

状态定义在内置的 `assets/pet/pet-state.json` 里，宿主只负责解释执行。

```json
{
  "initial": "idle",
  "states": {
    "idle":   { "clip": "idle",   "loop": true,  "priority": 0, "interruptible": true },
    "idle_b": { "clip": "idle_b", "loop": true,  "priority": 0, "interruptible": true },
    "happy":  { "clip": "happy",  "loop": false, "priority": 2, "next": "idle", "interruptible": true, "durationMs": 1200 },
    "drag":   { "clip": "drag",   "loop": true,  "priority": 3, "interruptible": false },
    "click":  { "clip": "click",  "loop": false, "priority": 2, "next": "idle", "interruptible": false, "durationMs": 900 }
  },
  "rules": [
    { "from": "idle", "trigger": "click", "to": "click" },
    { "from": "idle", "trigger": "drag_start", "to": "drag" }
  ],
  "idleRotate": { "everyMs": [8000, 15000], "sequence": ["idle", "idle_b"] }
}
```

执行规则：

1. 迁移只能由两种事件触发：宿主事件（`click`、`drag_start`、`panel_open`、外部插件通过 `services.pet.play()` 请求）和定时器（`idleRotate`）。
2. 每个状态有 `priority`（0–3）和 `interruptible`（必填，缺省 `true`）。请求进入新状态时：新优先级 > 当前优先级 → 立即切换，不论当前状态是否可打断；优先级相等 → 仅在当前状态 `interruptible: true` 时切换；新优先级更低 → 一律丢弃，不排队。
3. `loop: false` 的 clip 播完自动跳到 `next`（缺省回初始状态）。**GIF 无法通知播放结束**，所以 `loop: false` 的状态必须显式给 `durationMs`；缺失时该状态按 `loop: true` 处理并记 warning（宁可循环，也不要永远卡在播完的最后一帧）。
4. 未知状态 / 缺失 clip 一律回落 `idle` 并记 warning，不允许崩溃。

**动画抽象**：前端维护 `AnimationClip` 接口，第一版实现是 `ImgClip`（切换 `<img src>` 播 GIF）。

```ts
interface AnimationClip {
  play(from?: number): void
  stop(): void
  onEnd(cb: () => void): void
  preload(): Promise<void>
  readonly durationMs: number | null
}
```

后续如需换成序列帧或 WebP，只新增 `SpriteClip` 实现，状态机与业务代码不动。GIF 无法暂停/跳帧/控制速度，这是已知局限，接口就是为将来替换留的。

**资源**：`assets/pet/{pet-state.json, clips/*.gif}` 随本体打包，不开放用户替换。状态机配置是内置资源，不是"皮肤"概念——主题只管颜色（§8.7），两者无关。

### 8.3 面板与网格布局

- 使用 `grid-layout-plus`，`cols: 8`，`margin: 8`，`responsive: false`（桌宠窗口尺寸可控，不做断点重排，避免用户布局被自动改乱）。
- **`rowHeight` 不是常数，等于当前列宽**：面板宽度变化时先用 `ResizeObserver` 量出列宽，再把它写回 `rowHeight`。这样单元格永远正方形，1×1 就是 1:1。代价见下。

**纵向滚动**：网格只在纵向滚动，不做横向——宽度恒定 8 列，横向永远不需要滚。行数随卡片增加而增长，超出可视高度就整体纵向滚动。

- 滚动容器是网格的父层，网格本身不设固定高度。
- **拖动卡片期间必须锁滚动**：`overflow: hidden` 并冻结 `scrollTop`，松手后恢复（若拖到边缘需要自动滚动，用 `scrollBy` 手动做，不要让浏览器默认行为参与，否则卡片坐标会算错、松手后位置偏移）。
- 滚动条宽度 6px，颜色取 `--dp-color-outline`，hover 时加深到 `--dp-color-on-surface-variant`；不做悬浮自动隐藏，桌宠面板需要一眼看出"下面还有东西"。
- 新增卡片后自动滚到新卡片位置。

**网格单位换算**（插件作者必须知道这个公式）：

```
列宽 colW = (网格可用宽度 - margin × (cols - 1)) / cols
           其中 网格可用宽度 = 面板宽度 - 2 × margin（网格容器内边距）
rowHeight = colW                       ← 正方形的前提
卡片外廓宽 = colW × w + margin × (w - 1)
卡片外廓高 = colW × h + margin × (h - 1)
卡片内容区 = 外廓 - 20px                ← 无边框，内边距 10px × 2
```

默认面板 900×640 时 `colW = (900 - 72) / 8 = 103.5`，于是：

| 尺寸 | 外廓 | 内容区 | 适合放什么 |
|---|---|---|---|
| 1×1 | 104×104 | 84×84 | 一个图标、一个数字、一个开关 |
| 2×1 | 215×104 | 195×84 | 一行文字 + 图标、进度条 |
| 2×2 | 215×215 | 195×195 | 小型列表、三条待办 |
| 3×3 | 327×327 | 307×307 | 常规功能页 |

**为什么是 8 列而不是 12 列**：900 宽的面板分成 12 列，列宽只有 66，1×1 放不下任何文字，插件作者会被迫从 2×2 起步，最小的布局单位就失去意义了。8 列时 1×1 约 104×104，恰好装一个图标级控件。

**正方形换来的代价**：既然 `rowHeight` 跟着列宽走，面板变宽时单元格会等比放大，而不是多出列。900 宽时可见 5 行，拉到 1200 宽单元格涨到约 137，可见行数掉到 3。这是"单元格永远是正方形"的必然结果，接受它。

备选方案是"固定单元边长 + 列数自适应"（单元锁在 104–120，面板变宽时挤出更多列），版式更稳定，但列数变成变量，`cols` 的语义会浮动，用户拖动窗口时布局还会重排。**不采用**，等真有用户抱怨"卡片太大"再考虑。
- 布局数据 `LayoutItem = { i: instanceId, sizeId: string, x, y }`，持久化在 `layout.json`。**不存 `w`/`h`**——它们由 `sizeId` 从清单的 `sizes[]` 里查出来。这样插件调整档位尺寸（比如把"大"从 4×5 改成 4×4）时，用户的布局自动跟着变，不会留下过时的像素。
- 加载时 `sizeId` 在清单里找不到 → 回落 `defaultSize`，重新计算 `w`/`h`，并记 warning。这是插件升级删档位的唯一兜底。
- 每张卡片是一个"卡片实例"，由宿主生成的 `instanceId` 唯一确定。同一张卡片（`pluginId + cardId`）可以在一个面板里出现任意多次，每个实例各自挂载、各自持有 `ctx`、各自独立存数据（见 §8.4.6）。
- 头部区：标题、添加卡片按钮 `＋`、编辑按钮（铅笔）、设置齿轮。
- 卡片外框：统一由宿主绘制，**纯色填充、无边框**——圆角 + `surface-container` 实底，hover 时底色升到 `surface-container-high`。插件的渲染结果挂在外框内部的容器上，**插件不得自绘卡片背景、边框、阴影**：那是宿主状态反馈（hover、拖动、加载中）的载体，插件画上去就会打架。
- 界面层次靠 `surface-container-*` 的明度阶梯表达，不靠描边。这条同时约束宿主和插件：插件在卡片内做分区，用 `surface-container-high` / `highest` 叠一层实底，不要用 `1px solid` 画分隔线。
- 卡片为空/插件加载失败：显示占位 + 重试按钮，不影响其他卡片。

#### 8.3.1 两种模式：浏览态与编辑态

**浏览态（默认）**

- 卡片内容完全可交互：滚动、点击、输入、拖动图表都正常。
- **卡片不可拖、不可改尺寸**。
- hover 只把底色升一级，不出现任何浮层按钮。
- 卡片内需要"更多操作"（刷新、设置某一项）由插件自己画在自己的内容里，宿主不提供。

**编辑态**

- 进入：标题栏的铅笔按钮。退出：顶部的"完成"、`Esc`、或切换到设置页。
- 所有卡片内容层 `pointer-events: none` + `opacity: 0.55`，彻底消除"点内容还是拖卡片"的歧义。
- 整卡可拖，按网格吸附。
- **没有拉伸改尺寸的手柄，也没有换档控件**。尺寸在添加时由抽屉里选中的那一项定型（见 §8.3.2），此后不可更改——卡片底部不再浮出档位分段控件。
- 想要别的尺寸就删掉再添加一项。这条是刻意的：卡片内容按档位写死了版式，中途换档等于重挂载，插件内部状态会丢，用户看到的是"我的输入没了"，比重新添加更费解。
- 右上角出现删除按钮（`error` 实底 + 白色 ×）。点击立即删除、不弹确认框，但底部出现"已删除 · 撤销"条，停留 5 秒。
- 显示网格辅助线与每张卡的尺寸标签（`3×2`）。
- 顶部标题区变为"编辑布局 · 完成"。
- **只在拖动手势进行期间锁滚动**（见上）。空闲的编辑态仍可滚动：先把视图滚到目标区域，再开始拖。
- 不做“拖到边缘自动滚动”。插件的拖拽位置只由指针增量驱动、不读容器 `scrollTop`，容器一滚卡片就会朝指针反方向逃逸；自己写 `scrollBy` 只是换了触发者，脱钩的根因没变。

**为什么单独做一个编辑态**，而不是"hover 出按钮 + 随时可拖"：

1. 卡片里会有滚动区、输入框、图表拖拽，随时可拖会让"点"和"拖"互相抢手势。4px 位移阈值只能缓解，解决不了——手指按下时机器没法知道用户想拖卡片还是滚列表。
2. 删除按钮常驻 hover 会显著提高误删概率。
3. 网格线和尺寸标签平时显示太吵，只有编辑态才需要。

代价是多一次点击才进编辑，但布局调整是低频操作，这个代价值得付。

编辑态下支持键盘：方向键移动选中卡片 1 格，`Delete` 删除。**不支持任何改尺寸的操作**——尺寸由添加时选定的 `sizeId` 决定，自由改一格会造出档位表里不存在的 `w`/`h`。全局键盘监听必须先排除输入框焦点（抽屉里有搜索框），否则退格会删掉选中的卡片。

#### 8.3.2 添加卡片实例的路径

**入口**

1. 标题栏的 `＋`（浏览态和编辑态都在）。
2. 面板空白处右键 → "添加卡片"。

**抽屉**

- 从右侧滑出，宽 320，占满内容区高度，背景 `surface-container-highest` + `shadow`。
- 顶部搜索框（插件装多了才用得上）。
- **按插件分组，一组一格，可整组收起**：分组头是"三角标 + 插件名 + 组件数"，点一下折叠、再点展开，三角标旋转 90°。多个分组可以同时展开，不做手风琴——用户常常要从两个插件里各拿一个，收一个开一个会反复折腾。
- **默认全部展开**。默认收起看起来更清爽，但抽屉一打开只有几行插件名，用户得先猜"组件藏在哪个名字后面"，多一次点击就为省一点高度，不划算。
- **搜索时忽略折叠状态，命中结果一律展开**。否则搜到了却被折叠藏住，等于搜不到。搜索只还原展开，不改用户手动收起的选择——清空搜索后原来的折叠状态还在。
- 分组内列出该插件的 `contributes.cards`，**每个组件按档位拆开**：一档一项。每项：插件图标 + 卡片名 + 该档位的尺寸文案 + 该档位的方格缩略图。同名卡片的两档必须靠尺寸文案区分，否则列表里两行看起来一模一样。
- **尺寸文案一律写 `w×h`**（`2×1`、`3×3`），不用"小 / 中 / 大"。档位名是作者自定的，同一个"中"在不同插件里占的格子可能完全不同；数字是唯一不需要翻译也没有歧义的东西。
- 缩略图按该档位的 `w:h` 画成方格，**直角、不描边圆角**——它表达的是"占几个格子"，画成圆角图标就会被读成一个 logo。
- 多档组件默认档位排在最前，并标一个 `默认` 徽标——用户不知道作者推荐哪一档。
- 被禁用的插件不列出；一个插件都没有时显示"还没有安装插件"和"打开插件文件夹"按钮。
- **点一项即添加，抽屉不关闭**，允许连续添加；抽屉底部显示"本次已添加 N 个"。

**落位规则**（必须写死，否则每次位置随机，用户会觉得失控）

1. 取点击那一项的档位（就是用户选的尺寸），得到 `w × h`。
2. 从 `(0,0)` 起逐行扫描，找到第一个能完整放下 `w × h` 的空位。
3. 放不下则追加到当前最大 `y + h` 的下一行，`x = 0`。
4. 添加后滚动到该卡片，并用 `outline` 色实底高亮 1.2 秒。
5. `w` 超过 8 列（插件写错）时夹到 8 并记 warning。

**多档位的组件怎么添加**：抽屉里**一个档位一项**，点了哪一项就以哪个尺寸落地，**添加即定型**。所以这里不弹尺寸选择框，也没有"先按默认加进去再调"的中间态——选择发生在抽屉里，添加是一步操作。

这样做的理由是：尺寸决定了插件挂载哪一套版式，换档等于重挂载，插件内部状态（输入框里的字、列表滚动位置）必然丢失。把换档放在加完之后，用户会以为"只是变大一点"，结果丢数据。把选择提前到添加这一步，就没有可丢的东西。

代价是抽屉项数 = 组件数 × 档位数，装多了列表会长。所以搜索框必须能按卡片名筛，且同名档位项的尺寸文案要一直可见。

#### 8.3.3 卡片的三种内容状态

同一时刻只有一种，由宿主决定：

| 状态 | 何时出现 | 谁画 |
|---|---|---|
| **正常** | 默认 | 插件的 `mount` 结果 |
| **已开窗** | 该实例打开了组件窗口（§8.1） | 宿主：插件图标 + “已在独立窗口打开” + 一行“点击聚焦” |
| **加载失败** | 插件加载失败或 `mount` 抛错 | 宿主：错误文案 + 重试按钮 |

- 占位态**插件不参与**——它此时没有 `mount`，画不了任何东西。所以占位是宿主的固定版式，插件不能定制。
- 点“已开窗”的占位卡片是**聚焦已有窗口**，不是重新 mount，也不是再开一个。
- 卡片外观（圆角、底色、hover 升级）在三种状态下完全一致，只有内容区不同。这样用户不会因为卡片"看起来变了"而以为实例被替换。
- 状态切换时卡片的 `instanceId`、网格坐标、档位都不变。

### 8.4 插件系统

#### 8.4.0 术语

三个层级，从大到小，**不要混用**：

| 概念 | 是什么 | 唯一标识 | 谁创建 | 代码里对应 | 持久化在哪 |
|---|---|---|---|---|---|
| **插件** | 一个安装单元：一个文件夹、一份清单、一段代码 | `pluginId`（`com.you.pomodoro`） | 开发者写，用户安装 | `index.js` 导出的 `activate()` | `<appData>/plugins/<pluginId>/` |
| **组件** | 插件对外提供的一种界面单元，是**类型**不是东西。声明了但用户没添加，就什么都不存在 | `pluginId + cardId`（`com.you.pomodoro` + `pomodoro`） | 插件作者在 `contributes.cards[]` 里声明 | `registerCard(cardId, module)` | 就在插件包里，没有独立文件 |
| **组件实例** | 用户点一次“添加”后，网格里多出来的那个方块 | `instanceId`（宿主生成，`inst_7f3a`） | 用户 | `mount(el, ctx)` | `layout.json` 的一条布局 + `plugin-data/<pluginId>/data.json` 的 `instances` 段 |

**用番茄钟举例**：

- 插件：`com.you.pomodoro` 这个文件夹。用户装了它，但没添加任何东西，此时面板里什么都没有。
- 组件：插件声明了一个 `pomodoro` 组件——默认 3×4、最小 2×3。
- 组件实例：用户在抽屉里点了两次“番茄钟”，网格里出现两块，各自计时、各自存数据、标题自动叫“番茄钟”和“番茄钟 · 2”。

**运行期对应关系**（这是最容易搞错的地方）：

```
激活一次           activate()          全插件一次
登记每个组件类型    registerCard()       每个 cardId 一次
挂载每个实例        mount(el, ctx)       每个 instanceId 一次
```

一个插件有 3 种组件、共 5 个实例时：`activate` 跑 1 次，`registerCard` 跑 3 次，`mount` 跑 5 次。

**命名约定**：

- 对外概念统一叫「组件」——用户说“加一个番茄钟组件”，指的是组件实例。
- 「卡片」只用来描述视觉形态，即组件实例渲染出来的那个圆角方块。文档里统一写“卡片外框”“卡片底色”，不写“组件外框”。
- 一句话：**组件是被实例化的东西，卡片是实例化之后的样貌。**

**不在这三个层级里的东西**：主题（宿主资源，见 §8.7）、设置页（宿主界面，不是组件）、宠物动画状态（宿主资源，见 §8.2）、命令（插件的另一种贡献类型，没有界面）。这四样都不该被叫作组件。

#### 8.4.1 插件目录与清单

```
<appData>/plugins/<pluginId>/
  manifest.json
  index.js          # 单文件 ESM
  style.css         # 可选，插件自行注入
```

```json
{
  "id": "com.example.pomodoro",
  "name": "番茄钟",
  "version": "1.0.0",
  "author": "someone",
  "description": "一个番茄钟",
  "engines": { "pet": "^1.0.0" },
  "main": "index.js",
  "icon": "icon.png",
  "contributes": {
    "cards": [
      {
        "id": "pomodoro",
        "title": "番茄钟",
        "defaultSize": "medium",
        "sizes": [
          { "id": "small",  "w": 2, "h": 2, "label": "小" },
          { "id": "medium", "w": 3, "h": 4, "label": "中" },
          { "id": "large",  "w": 4, "h": 5, "label": "大" }
        ],
        "window": { "defaultWidth": 640, "defaultHeight": 480, "minWidth": 480, "minHeight": 360 }
      }
    ],
    "commands": [
      { "id": "pomodoro.start", "title": "开始专注" }
    ]
  }
}
```

- `engines.pet` 用语义化版本范围匹配宿主版本，不匹配的插件不加载，在设置里标灰并提示。
- `id` 必须是反向域名式，全局唯一，作为存储命名空间的前缀。
- Rust 侧校验：清单结构、`main` 路径不得逃出插件目录（拒绝 `..` 与绝对路径）、文件存在性、大小上限（单文件 8MB）。
- 卡片的 `title` 只用在添加抽屉和设置页的列表里——**卡片本身没有标题栏**，界面上不显示它。
- `window` 可选，声明组件窗口的初始与最小尺寸（§8.1）。不写就说明这个组件不需要独立窗口；此时 `ctx.requestExpand()` 调用返回 `{ ok: false, reason: 'not-supported' }`，宿主不报错也不弹窗。

**卡片尺寸是离散档位，不是连续值。** `sizes[]` 每项是一个档位，`w`/`h` 是网格单位。

- `sizes` 至少一项。只给一项 = 固定尺寸卡片，完全合法。
- 建议 2–3 档，不超过 4 档。档位越多，作者越不可能把每一档都设计好。
- `defaultSize` 必须是某个档位的 `id`，缺失或写错时取 `sizes[0]`。
- **档位 `id` 一旦发布就不能改、不能删**——布局里存的是 id（§8.3）。插件升级后删掉某个 id 时，宿主把该实例回落 `defaultSize`，并在设置 → 插件里提示"该组件已不再支持你选用的尺寸"。
- `label` 是给作者自述档位语义的可选字段（`小 / 中 / 大`），**当前不参与界面显示**：抽屉的档位项一律按 `w×h` 标注（§8.3.2）。别指望它出现在面板上——「大」在不同插件里不是同一个尺寸，用户只能信格子数。

**命令**：`contributes.commands[]` 只是元信息（`{ id, title }`），实际行为由插件在 `activate` 里用 `registerCommand(id, fn)` 注册。

- 命令**不进主界面**，统一收进宠物右键菜单的"扩展"子菜单；托盘菜单保持四个固定项不变。
- 完整 id 是 `pluginId:commandId`，插件之间用 `services.commands.run(完整 id)` 调用。
- 声明了但没注册的命令在菜单里显示为禁用——这通常意味着插件加载失败，用户能一眼看出来。
- 插件可以只声明命令、不声明组件，这类插件装完面板里什么都不会出现，符合预期。

#### 8.4.2 加载流程

1. 启动时 Rust 扫描插件目录，返回清单数组（只读，不执行代码）。
2. 前端过滤出不兼容/未启用的插件。此阶段不加载任何插件 JS。
3. 面板首次需要渲染某插件的卡片时，读取 `index.js` 源码。
4. `new Blob([src], {type:'text/javascript'})` → `URL.createObjectURL` → `import(blobUrl)`。
5. 调用 `mod.activate(ctx)`，得到 dispose 函数并缓存。同一插件的多个卡片实例共用一次 activate。
6. 插件最后一个卡片实例被移除、**且该插件没有存活的组件窗口**、且用户未禁用插件时，**不立即卸载**——保留到面板窗口关闭或设置里手动"重新加载"，避免频繁装卸。组件窗口各自持有独立的模块实例，不能因为面板里的卡片没了就 revoke 掉它正在用的 blob URL。
7. 卸载：调 dispose → `URL.revokeObjectURL` → 清理该插件的 UI 与订阅。

CSP 需放行 `blob:`（`script-src 'self' blob:`）。若将来插件体积超过阈值，改用自定义协议提供文件，但那需要先验证跨 origin 的模块加载（MIME + CORS），不在第一版范围。

**插件静态资源寻址**：blob 模块没有可用的 base URL，`index.js` 里的相对路径（`new Image().src = './icon.png'`）必然失效。所以资源一律走 `ctx.asset('icon.png')`：

- Rust 侧注册受控的 asset 协议（Tauri 的 `asset` 协议限定到插件根目录），返回 `convertFileSrc(absPath)` 形式 URL。
- CSP 相应放行该协议（`img-src` / `media-src` / `font-src` 增加 `asset:` 与 `http://asset.localhost`，Windows 上协议形如 `http://asset.localhost`）。
- 插件不得自己拼绝对路径，`asset()` 内部做路径规范化，越界（`..`）直接返回空串并记 warning。
- 这条同样需要 spike 验证（§12 第 2 条扩展到资源加载）：若某平台 asset 协议行为异常，退路是宿主读文件转 base64 返回 `data:` URL，代价是内存与体积。

**为什么不用 `asset://` 或 `file://`**：webview 禁止 `file://` 加载模块；`asset://` 是跨 origin，模块加载受 MIME 与 CORS 双重限制，各平台 WebView 行为不一致。blob URL 同源、MIME 可控，是三平台唯一稳定的做法。

#### 8.4.3 插件 API

```ts
// activate() 收到的：插件级，一个插件一份
export interface PluginContext {
  pluginId: string
  version: string
  registerCard(id: string, card: CardModule): void
  registerCommand(id: string, run: () => void | Promise<void>): void
  services: Services                 // 插件级服务：sharedStorage / files / events / notify / pet / llm / audio / commands
                                     // 唯独没有 storage —— 它必须绑定 instanceId，只在 CardContext 上
  log: Logger
  onDispose(fn: () => void): void
}

// mount() 收到的：卡片实例级，一个卡片实例一份
export interface CardSize {
  sizeId: string     // 当前档位 id，插件用它决定渲染哪一套版式
  width: number      // CSS 像素
  height: number
  cols: number       // 占了几列（1–8）
  rows: number       // 占了几行
}

export interface CardContext {
  pluginId: string
  cardId: string
  instanceId: string                 // 同一 cardId 可出现多次，靠它区分
  instanceIndex: number              // 同 cardId 实例的序号，从 0 开始；编辑态角标和插件自标注用
  size: CardSize                     // mount 时的尺寸，之后由 onResize 推送新值
  onResize(cb: (size: CardSize) => void): () => void
  requestExpand(opts?: { width?: number; height?: number; title?: string }): Promise<ExpandResult>
  isExpanded: boolean                // 当前 mount 是否发生在组件窗口里
  onExpandChanged(cb: (expanded: boolean) => void): () => void
  theme: ThemeAccess                 // 颜色 token 的 JS 通道，见 §8.4.4
  services: Services                 // 插件级服务全部可用，外加 storage（自动绑定本实例）
  asset(path: string): string        // 插件目录内资源的可访问 URL
  log: Logger
  onDispose(fn: () => void): void
}

export interface CardModule {
  mount(el: HTMLElement, ctx: CardContext): (() => void) | void
}

export type ExpandResult =
  | { ok: true }
  | { ok: false; reason: 'not-supported' | 'too-many-windows' | 'failed' }
```

`requestExpand()` 只在卡片里调用有意义：在组件窗口里调它等价于聚焦自己。它返回的是"请求已被受理"，不是"用户已经看到"——窗口的创建与实例转移是异步的，插件不要在这之后立刻假设自己已经变大。

**`el` 是什么**：宿主在卡片外框内 `attachShadow({mode:'open'})`，再往 shadow root 里放一个满尺寸的 `<div id="dp-card-root">`，传给插件 `mount` 的就是这个 div。所以插件的 DOM 天然在 Shadow DOM 里，样式天然隔离；插件往 `el` 里挂节点即可，**不要自己再 `attachShadow`**。

- **两个上下文分开是硬性设计**：`registerCard`/`registerCommand` 是插件级语义，放进实例级会让"这张卡片注册了另一张卡片"这种怪事成为可能。类型包对第三方是契约，一次说清好过后面加泛型。
- `onDispose` 两处都有，作用域不同：插件级的在插件卸载时触发，实例级的在该卡片被移除时触发。
- **一个插件可以有任意多个实例**。`activate()` 全插件只跑一次，`mount()`/`dispose()` 每个实例各跑一次。插件要把"实例级的状态"放在 `mount` 里，"插件级的东西"（注册卡片、订阅全局事件）放在 `activate` 里；把实例状态写进 `activate` 的闭包会让两个实例共享一个计时器，这是多实例最常见的 bug。
- **存储分两级**：`services.storage` 自动按 `instanceId` 隔离（两个番茄钟各算各的），`services.sharedStorage` 按 `pluginId` 共享（存插件级的偏好、token 之类）。默认用前者，想跨实例共享必须显式选后者——反过来（默认共享）会让用户删掉一个卡片顺手清空另一个卡片的数据。
- `asset(path)` 让插件拿到自己目录里图片/音频的 URL（见 §8.4.2），插件不需要知道资源是怎么被托管的。
- Vue 适配器：`defineVueCard(Component)` 返回 `CardModule`，内部 `createApp(Component).mount(el)`，卸载时 `app.unmount()`。
- 插件不得直接 `import` 宿主内部模块；只能通过 `ctx`。构建期把 `vue` 标为 external 的可选方案（宿主通过 importmap 提供 blob 模块）作为 DX 增强，第一版插件可以自带运行时，不强制。

#### 8.4.4 样式隔离

**视觉基调：纯色、无边框。** 所有卡片是实色填充的圆角块，没有描边、没有阴影、没有渐变。层次靠 `surface-container-*` 五级明度阶梯表达（见 §8.7 的层次映射表）。插件在卡片内做分区时，用更高一级的实底，不要画分隔线。

- 每张卡片的内容层挂 `Shadow DOM`（`componentEl.attachShadow({mode:'open'})`），插件在自己的 shadow root 里渲染。
- 宿主向 shadow root 注入一个 `<style>`，内容为 CSS 自定义属性（颜色、圆角、间距、字号层级、暗色/亮色值）。主题切换时只改宿主侧 `:root` 变量，通过 `:host` 继承自动生效。
- 插件需要"打破"隔离的合法通道只有一个：使用 token 变量。文档里给出 token 清单。

**插件怎么拿主题颜色**，两条通道，按用途分：

1. **CSS 通道（首选）**：CSS 自定义属性会穿透 shadow 边界继承，插件直接写 `background: var(--dp-color-surface-container)`，宿主切主题时自动跟着变，零代码。同时发一个 `@dp/tokens` 类型包，导出 `tokens.primary === 'var(--dp-color-primary)'` 之类的常量，让 TS 有补全、不会拼错。
2. **JS 通道（备用）**：canvas 绘图、图表库配色这类拿不到 CSS 变量的场景，走 `ctx.theme`：

```ts
export interface ThemeAccess {
  getColor(token: string): string          // 返回当前实际色值，如 '#8AB4F8'
  scheme(): 'light' | 'dark'
  onChange(cb: () => void): () => void     // 主题或明暗切换时触发，供 canvas 重绘
}
```

`getColor` 从 shadow root 的 computed style 读 `--dp-color-<token>`，插件不需要自己维护色值表，也不需要知道当前是明是暗。拿不到该 token 时返回空字符串并记 warning，不抛异常。

#### 8.4.5 开发与构建

- 提供 `create-pet-plugin` 脚手架（Vite，`build.lib` + `inlineDynamicImports` + `external: ['vue']` 可选），产出 `manifest.json` + `index.js`。
- 开发模式下：设置里允许把某个插件的 `main` 指向 `http://localhost:5174/index.js`。Vite 开 `server.cors: true`；`import` 时拼 `?t=<timestamp>` 绕开模块缓存。这样改代码刷新面板即可，不用反复安装。
- 发布：把构建产物整个目录拷进 `plugins/`，或提供 `.petplugin`（zip 改名）由设置界面导入解压。

#### 8.4.6 卡片尺寸与响应式

**卡片尺寸是离散档位，不是连续值。** 用户只能作者给的几档之间切换，不能拖成任意大小。

为什么不做任意尺寸：8 列 × 无限行的组合有几百种，作者不可能每种都设计，实际结果一定是糊一个百分比布局，中间尺寸难看成什么样全看运气。固定档位下每一档都是被认真设计过的版式，界面上不会出现"半成品状态"。

**第一层：按档位分支（主要的做法）**

`ctx.size.sizeId` 就是当前档位，插件直接分派到不同的渲染函数：

```js
mount(el, ctx) {
  const render = {
    small: renderSmall,
    medium: renderMedium,
    large: renderLarge,
  }[ctx.size.sizeId] ?? renderMedium
  return render(el, ctx)
}
```

三份实现完全独立，不用写"从 2×2 变成 4×3 时怎么迁移 DOM"这类逻辑。切换档位时宿主会先调旧的 cleanup 再调新的 mount，`instanceId` 和存储都不变。

**第二层：CSS 容器查询（档位内部的细节适配）**

同一档位在不同面板宽度下像素尺寸仍然不同——面板 720 宽时"中"档是 244×244，1200 宽时是 411×411。所以档位内部还要能微调：

```css
.extra { display: none; }
@container (min-width: 300px) { .extra { display: block; } }
```

宿主给内容层设了 `container-type: size`，由浏览器原生重算，不经过 JS，不抖不掉帧。**能靠 CSS 解决的一律靠 CSS。**

**第三层：`ctx.size` / `onResize`（特殊场景）**

面板窗口尺寸变化、或档位切换时会触发 `onResize`，节流 100ms。它主要用来处理"同一档位、窗口被拉得很宽"的情况。拖动卡片位置**不会**触发它（位置变化不影响尺寸）。

宿主保证 `mount` 时 `size` 就是最终尺寸（先测量再挂载），插件不需要在首帧做二次测量或 `requestAnimationFrame` 等待。

**多实例在界面上的区分**：卡片没有标题，所以平时不显示序号——两个番茄钟长得一样就是一样，用户靠内容区分。**编辑态下**宿主在卡片左上角显示一个小角标（`#2`），方便用户认出哪个是哪个。`instanceIndex` 同时传给插件，插件如果愿意可以在自己的内容里标出来（比如"列表 2"）。

### 8.5 基础服务

| 服务 | 方法 | 说明 |
|---|---|---|
| `llm` | `chat(messages, opts)` / `stream(messages, opts, onDelta)` / `models()` | 全部经 Rust 代理；密钥不出后端 |
| `storage` | `get/set/remove/keys/clear` | 实例级，按 `instanceId` 隔离；落在 `<appData>/plugin-data/<pluginId>/data.json` 的 `instances.<instanceId>` 段 |
| `sharedStorage` | 同 `storage` | 插件级，按 `pluginId` 共享，跨实例同一份数据 |
| `files` | `pick()` / `save()` / `url()` / `list()` / `remove()` / `usage()` | 插件私有文件目录，用于图片、音频、视频 |
| `events` | `on/off/emit` | 只在当前窗口内广播；跨窗口事件需显式使用 `window` 频道 |
| `notify` | `notify({title, body})` | 系统通知；无权限时降级为面板内提示 |
| `pet` | `play(state)` / `say(text, ms = 4000)` | 跨窗口发事件给宠物窗口；`say` 由宠物窗口渲染气泡 |
| `audio` | `nowPlaying()` / `subscribe(cb)` / `play()` / `pause()` / `toggle()` / `next()` / `previous()` / `seek(ms)` | 读系统当前播放并控制；能力按平台降级，失败返回原因而不抛错 |
| `commands` | `run(id)` / `list()` | 执行已注册的命令；`id` 必须写成 `pluginId:commandId` |
| `log` | `debug/info/warn/error` | 带 `pluginId` 前缀，写入滚动日志文件（上限 5MB×2） |

设计纪律：**服务只加不删；新增服务要同步更新文档与类型包**。`ctx.services` 是唯一受控入口，将来做 iframe 沙箱时被替换为 RPC 传输层。

#### 8.5.1 系统音频服务

三平台没有一个统一的公开 API，这是这个服务最大的现实约束：

| 平台 | 机制 | 读信息 | 控制 |
|---|---|---|---|
| Windows | GSMTC（WinRT `GlobalSystemMediaTransportControlsSessionManager`） | 完整 | 完整 |
| Linux | MPRIS over D-Bus（`zbus`） | 完整 | 完整 |
| macOS | 无公开 API | 部分 | 部分 |

macOS 三条路都不理想：MediaRemote 是私有框架，新系统上未授权调用直接返回空；AppleScript 只能覆盖 Music / Spotify 这类可脚本化播放器；读系统级 now-playing 依赖 entitlement。**第一版 macOS 只保证 AppleScript 覆盖的播放器，其余返回 `null`**，并在设置里把这条限制写明，不要让用户以为是 bug。

```ts
interface NowPlaying {
  title: string; artist: string; album: string
  artworkUrl: string | null
  appName: string
  durationMs: number; positionMs: number; isPlaying: boolean
}
type AudioResult = { ok: true } | { ok: false; reason: 'unsupported' | 'no-session' | 'blocked' }
```

- `nowPlaying()` 无播放时返回 `null`，不抛异常。
- `subscribe(cb)` 变化驱动推送并节流到最多 1 秒一次。**播放进度不参与推送**——前端拿 `positionMs` 加本地时间自己推算，避免为一条进度条每秒唤醒 Rust。
- 控制方法返回 `AudioResult`。平台不支持或播放器不响应 → `{ ok: false, reason }`，由插件决定怎么提示，宿主不弹窗。
- **隐私**：读当前播放内容等于读用户行为。设置里有独立开关（默认开）；插件安装提示必须列出"读取你正在播放的音乐"，不列就不注入 `audio` 服务。

#### 8.5.2 插件数据存储

**存在文件里，不存在 `localStorage` 里。** `localStorage` 有两个致命问题：卸载插件会留下清不掉的残留，以及和应用的 `appData` 目录分离、无法导出和备份。所以存储一律经 Rust 落到 `<appData>/plugin-data/<pluginId>/data.json`。

**目录结构**（一个插件一个目录，数据和文件都归在它下面）：

```
<appData>/plugin-data/<pluginId>/
  data.json        # 全部结构化数据
  files/           # 媒体文件（见 §8.5.3）
    cover-3f2a.png
    clip.mp4
```

**`data.json` 的格式**（实例数据是它的子分区）：

```json
{
  "$version": 1,
  "shared": { "defaultDuration": 25 },
  "instances": {
    "inst_7f3a": { "elapsed": 42, "todos": ["写文档", "调参数"] },
    "inst_a12c": { "elapsed": 0 }
  }
}
```

**接口**（`services.storage` 是实例级，`services.sharedStorage` 是插件级，两者方法相同）：

```ts
interface Storage {
  get<T = unknown>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>   // 值必须可 JSON 序列化
  remove(key: string): Promise<void>
  keys(): Promise<string[]>
  clear(): Promise<void>
}
```

**只有两级作用域**：`storage` 绑定实例，`sharedStorage` 绑定插件。**没有"组件级"**——同一组件的多个实例要共享某个配置，用 key 前缀自己约定（`weather.unit`、`weather.days`）。

**作用域绑在对象上，不绑在 key 上。** `mount` 拿到的 `ctx.services.storage` 已经绑定本实例的 `instanceId`，作者不需要也不应该传 id。同一个 key 在不同实例里指向不同位置：

| 调用位置 | 实际读写路径 |
|---|---|
| 实例 `inst_A` 的 `storage.get('text')` | `instances.inst_A.text` |
| 实例 `inst_B` 的 `storage.get('text')` | `instances.inst_B.text` |
| 任意位置的 `sharedStorage.get('text')` | `shared.text`（所有实例所有组件共用，会串） |

一个插件里的所有组件共用同一份 `data.json`，但每个实例只碰自己那个段——所以"便签写 `text`"和"待办写 `text`"天然不冲突，它们的 `instanceId` 不同。真正会串的只有 `sharedStorage`，这也是它需要 key 前缀约定的原因。

这样设计是为了让人**没法用错**：没有 `instanceId` 参数，就不存在传错 id 的可能；`PluginContext` 上干脆不提供 `storage`，避免在插件级误用。

不做第三级的理由：绝大多数插件只用得上实例级，加一层会让作者每次都要想"这个该放哪"，而收益只是省掉一个前缀约定。约定写错的代价（串到别的组件）由插件自己承担，宿主不拦。

**运行时的落盘流程**：

```
任一 webview 首次访问该插件
  └─ Rust 的 PluginStore 读 data.json（不存在则视为空）→ 进 Rust 进程内存
       └─ 之后前端 get/set 都是 RPC，只改这份唯一的内存副本
            └─ set 触发 400ms 防抖，到期后整份序列化
                 └─ 写 data.json.tmp → fsync → rename 覆盖 data.json
```

- **唯一写者是 Rust**：组件窗口（§8.1）引入后，同一插件的多个实例可能同时活在不同 webview 里。若每个 webview 各自持有一份内存副本，整份重写会互相覆盖。所以 `data.json` 的内存副本只有一份，住在 Rust 的 `PluginStore` 里；前端 `get`/`set` 都是 RPC，防抖、原子写、强制 flush 全部在 Rust 侧完成，前端不碰文件。
- 这条顺带解决一个旧隐患：面板窗口隐藏或重载时前端的防抖计时器会丢，未落盘的写入就没了；下沉到 Rust 后不会。
- **整份重写**，不做增量。1MB 上限下序列化 + 写入在 5ms 量级，不值得为增量付出复杂度。
- **`maxWait` 3 秒**：防抖不是无限的。如果插件每 300ms 就 `set` 一次，防抖永远不触发，所以从第一次脏写入起最多等 3 秒就强制落盘一次。
- **强制 flush 时机**：面板窗口关闭、应用退出、插件卸载、实例被删除。这四个点都同步等写入完成再继续。
- **崩溃容忍度**：进程被强杀最多丢最近 400ms 的写入（或 3 秒内的最后一次）。这是防抖的代价，接受。
- **写入失败**（磁盘满、权限）：重试一次；仍失败则记 `error` 日志并在设置里把该插件标为"数据无法保存"。**此时 `set` 仍然成功返回，只改内存**——不让磁盘问题毁掉用户的当前操作，但要让他知道下次启动会丢。
- **保留上一版**：每次落盘成功后把旧文件留成 `data.json.bak`。启动读取失败（文件损坏）时回退到 `.bak`，再失败才视为空数据。

其余规则：

- 接口全是 `Promise`，但底层是内存操作，不会真的等磁盘。
- `set` 立即生效：连续 `set('a', 1)` 再 `get('a')` 拿到的是 1，没有"还没写进去"的时序陷阱。
- `value` 为 `undefined` 等价于 `remove`。
- 序列化失败（循环引用、函数、DOM 节点）时 reject 并在错误信息里指明是哪个 key。
- **`mount` 之前数据已加载完毕**，插件可以在 `mount` 里直接 `await get(...)`，不需要处理"还没读出来"的状态。

**配额**：单个值序列化后不超过 256KB，单个插件全部数据不超过 1MB。超限直接 reject，给明确的 `QUOTA_EXCEEDED` 错误码，**不静默截断**。配额不是抠门，是**逼插件把二进制放进文件目录**——图片、音频、视频一律走 §8.5.3 的 `services.files`，`storage` 里只存 `save()` 返回的文件名。把图 base64 塞进 storage 会让 JSON 膨胀 33%，而且每次落盘都要重写整份文件。

**生命周期**：

| 事件 | 数据 |
|---|---|
| 用户删除组件实例 | **保留**。误删可以撤销，重新添加同名组件也还能取回 |
| 用户禁用插件 | 保留 |
| 用户卸载插件 | 删除整个 `plugin-data/<pluginId>/` 目录（数据与文件一起） |
| 用户重装同名插件 | 从零开始（卸载时已删） |

设置 → 插件里显示每个插件的数据占用，并提供"清理已删除实例的数据"按钮——长期使用后 `instances` 里会堆积用户早已删掉的实例数据，需要给用户一个回收的入口。

**迁移**：宿主不认识插件的数据结构，所以不做字段级迁移。`$version` 是**文件格式**的版本（宿主用），插件要自己管自己的 schema 版本：

```js
const schema = await ctx.services.storage.get('_schema') ?? 1
if (schema < 2) { /* 自己迁移 */ await ctx.services.storage.set('_schema', 2) }
```

**不能存什么**（写进插件文档）：API Key 等密钥（插件没有钥匙串访问权）、大于配额的文件、需要跨设备同步的数据。

#### 8.5.3 媒体与文件

**数据是 JSON，装不下二进制。** 组件的数据结构可以包含任意 JSON 值——字符串、数字、数组、嵌套对象都行，但图片、音频、视频必须落成文件，storage 里只存引用：

```json
{
  "cover": "cover-3f2a.png",
  "title": "夏天的风",
  "durationMs": 183000,
  "video": "clip.mp4",
  "tags": ["轻音乐", "循环"]
}
```

三种媒体来源，走三条不同的路：

| 来源 | 怎么拿 URL | 要不要上传/复制 | 典型用途 |
|---|---|---|---|
| 插件自带 | `ctx.asset('img/bg.png')` | 否，只读 | 图标、背景、内置示例素材 |
| 远程 | 直接写 `https://...` | 否 | 网络图片、封面、在线音源 |
| 用户本地 | `services.files.pick()` 后用返回的 `url` | 是，复制进私有目录 | 用户自己选的图、本地视频 |

**把 base64 塞进 storage 是不允许的做法**：JSON 膨胀 33%，一张 300KB 的图就吃掉 1MB 配额的近三分之一，还会拖慢每次落盘。配额的存在就是为了让这条路走不通。

**`services.files` 接口**：

```ts
interface PickedFile {
  name: string      // 复制进私有目录后的文件名
  size: number      // 字节
  mime: string
  url: string       // 可直接给 <img src> / <video src>
}

interface FileService {
  pick(opts?: { accept?: string[]; multiple?: boolean }): Promise<PickedFile[]>
  save(blob: Blob, opts?: { ext?: string }): Promise<PickedFile>   // 名字由宿主生成，见下
  url(name: string): string
  list(): Promise<{ name: string; size: number }[]>
  remove(name: string): Promise<void>
  usage(): Promise<{ bytes: number; limitBytes: number; fileCount: number }>
}
```

- 目录固定为 `<appData>/plugin-data/<pluginId>/files/`。`name` 不允许含路径分隔符或 `..`，越界直接 reject。
- `pick()` 打开系统文件选择器，选完由宿主**复制**进私有目录并返回新名字（同名冲突时加后缀）。**不留对原路径的引用**——用户把原文件删了、挪走了，组件不能跟着挂。
- 视频播放依赖 asset 协议支持 Range 请求（拖动进度条要用）。这条必须在 M4 用一段 20MB 的 mp4 实测，不支持就退化成整段加载。
- 配额：单文件 ≤ 50MB，每插件合计 ≤ 200MB。设置里显示占用并允许清空。
- 卸载插件时整个 `files/` 目录一并删除。

**CSP 相应放宽**：`img-src` / `media-src` 增加 `https:` 与 asset 协议。这会让插件能加载任意外部图片——但它本来也能发网络请求，不构成新的权限面；记在这里是为了让 CSP 的每一次放宽都有据可查。

**运行时生成的文件**（截屏、录音、导出图表、下载封面）走同一个入口：

```js
const blob = await new Promise(r => canvas.toBlob(r, 'image/png'))
const file = await ctx.services.files.save(blob)
await ctx.services.storage.set('lastShot', file.name)   // 必须原样存这个名字
```

- **文件名由宿主生成**：`<instanceId>-<时间戳>-<4位随机>.<ext>`。插件不要自己拼名字。宿主生成同时解决三件事——路径穿越、重名冲突、按实例回收。
- 扩展名从 `blob.type` 推断，推断不出用 `.bin`；插件可用 `save(blob, { ext: 'webm' })` 指定。
- 写入先落 `.part` 再 `rename`，中途崩溃不会留下半个文件。
- 目录按实例分：`files/<instanceId>/`，让"清理已删除实例的数据"能精确到文件。

**配额自查**：`files.usage()` 返回 `{ bytes, limitBytes, fileCount }`。超限时 `save()` reject，由插件自己决定删旧的还是报错，宿主不替它删。

**清理策略**：

| 事件 | 文件 |
|---|---|
| 删除组件实例 | 保留（与 storage 一致，配合撤销） |
| 卸载插件 | 整个目录删除 |
| 设置里"清理已删除实例的数据" | 删掉不属于任何现存实例的子目录 |
| 设置里"清理未引用的文件" | 见下 |

**不做自动 GC。** 宿主读该插件 `data.json` 里所有字符串值，与 `files/` 下的文件名比对，把匹配不上的列成"疑似未引用"，显示体积，**由用户点确认才删**。误删用户数据的代价远大于省下几百 MB。

这条依赖一个契约：**插件必须把 `save()` 返回的 `name` 原样存进 storage**，不能自己拼文件名。自己拼的文件宿主认不出来，会被当成未引用。文档里要把这条写成硬要求。

### 8.6 设置界面

位于面板窗口的 `#/settings`，左侧分组导航 + 右侧表单。所有改动即时生效并写盘。

**通用**
- 开机自启（Tauri autostart 插件）
- 界面语言（第一版：简体中文 / English，未翻译项回落中文）
- 主题：主题列表（内置 `default` + `themes/` 目录扫描到的），每个主题自带明暗两套配色
- 明暗模式：跟随系统 / 浅色 / 深色（与主题独立，见 §8.7）
- 关闭面板时的行为：隐藏 / 退出（默认隐藏）

**宠物**
- 缩放比例 0.5×–2×
- 置顶开关（默认开）
- 待机动作切换间隔
- 位置：记住 / 每次回默认位置 / 每块显示器各自记忆
- 点击穿透（实验，默认关；平台不支持时置灰并给出说明文案）

**功能面板**
- 重置布局
- 默认尺寸
- 插件卡片透明度/是否显示标题栏

**LLM**
- 服务商预设（OpenAI 兼容 / 自定义 base URL）
- API Key（写入系统钥匙串，界面上只显示后四位）
- 模型名、温度、超时
- "测试连接"按钮（走 Rust 代理发一次最小请求）
- 用量简记：本月请求次数（本地统计，不上传）

**插件**
- 已安装列表：名称、版本、作者、状态、卡片数
- 启用 / 禁用、重新加载、卸载
- 安装：选择 `.petplugin` 文件或目录
- 权限提示文案（A 方案下如实说明"该插件可访问你的文件与网络"）
- 开发者模式：允许从本地 dev server 加载（见 §8.4.5）

**关于**
- 版本、开源许可、打开日志目录、导出诊断信息
- 检查更新：v1 只做"跳转下载页"，不做应用内自动更新（见 §8.8）

### 8.7 主题系统

主题就是一个 JSON 文件，定义语义色 token。命名参考 Material Design 3 的 sys token，但只保留"够表达界面层次"的部分，不做完整照搬（不引入 ref 调色板层、不做 dynamic color）。

```json
{
  "$version": 1,
  "id": "default",
  "name": "默认",
  "shape": { "radius-sm": "8px", "radius-md": "14px", "radius-lg": "20px" },
  "schemes": {
    "light": {
      "colors": {
        "primary": "#0B57D0",            "on-primary": "#FFFFFF",
        "primary-container": "#D3E3FD",  "on-primary-container": "#041E49",
        "secondary": "#5C6B7F",          "on-secondary": "#FFFFFF",
        "secondary-container": "#E3E8EF", "on-secondary-container": "#1A2430",

        "surface": "#FBFCFF",            "on-surface": "#10161E",
        "on-surface-variant": "#5F6B7A",

        "surface-container-lowest": "#FFFFFF", "on-surface-container-lowest": "#10161E",
        "surface-container-low": "#F7F9FC",    "on-surface-container-low": "#10161E",
        "surface-container": "#F1F4F9",        "on-surface-container": "#10161E",
        "surface-container-high": "#E9EEF6",   "on-surface-container-high": "#10161E",
        "surface-container-highest": "#E1E8F2", "on-surface-container-highest": "#10161E",

        "outline": "#78838F",            "outline-variant": "#C9D2DE",

        "error": "#B3261E",              "on-error": "#FFFFFF",
        "error-container": "#F9DEDC",    "on-error-container": "#410E0B",
        "success": "#146C43",            "on-success": "#FFFFFF",
        "warning": "#8A5300",            "on-warning": "#FFFFFF",

        "scrim": "rgba(0,0,0,0.32)",     "shadow": "rgba(0,0,0,0.18)"
      }
    },
    "dark": {
      "colors": {
        "primary": "#8AB4F8",            "on-primary": "#0B1B2B",
        "primary-container": "#1E3A5F",  "on-primary-container": "#D6E4FF",
        "secondary": "#9AA7B8",          "on-secondary": "#12171E",
        "secondary-container": "#2A303A", "on-secondary-container": "#DDE3EC",

        "surface": "#14171C",            "on-surface": "#E6EAF0",
        "on-surface-variant": "#A3ADBC",

        "surface-container-lowest": "#0F1216", "on-surface-container-lowest": "#E6EAF0",
        "surface-container-low": "#14171C",    "on-surface-container-low": "#E6EAF0",
        "surface-container": "#1A1E24",        "on-surface-container": "#E6EAF0",
        "surface-container-high": "#22272F",   "on-surface-container-high": "#E6EAF0",
        "surface-container-highest": "#2C323C", "on-surface-container-highest": "#E6EAF0",

        "outline": "#3C4452",            "outline-variant": "#282E38",

        "error": "#F2B8B5",              "on-error": "#3B0A0A",
        "error-container": "#8C1D18",    "on-error-container": "#F9DEDC",
        "success": "#7DD8A6",            "on-success": "#062B18",
        "warning": "#F5C26B",            "on-warning": "#2E1F00",

        "scrim": "rgba(0,0,0,0.45)",     "shadow": "rgba(0,0,0,0.35)"
      }
    }
  }
}
```

**一个主题 = 一个文件，内含明暗两套配色。** 两套必须齐：缺一套整份主题不予加载（否则用户切到深色时拿到的是浅色值，白底白字）。`shape` 放在顶层共享，不随明暗变化——圆角不该在切换模式时跳动。

**明暗怎么定**：主题只提供两套值，实际用哪套由独立的 `colorMode` 决定，取值 `system` / `light` / `dark`。`system` 通过 `matchMedia('(prefers-color-scheme: dark)')` 解析并监听其变化。所以"选主题"和"选明暗"是两个独立选择：可以要"默认主题 + 跟随系统"，也可以要"某个彩色主题 + 永远深色"。

**配对规则**：凡是承载文字的底色，必须有一一对应的 `on-*`。纯装饰色（`outline`、`scrim`、`shadow`）没有配对。

- `on-surface` 是全局缺省前景色；五个 `on-surface-container-*` 允许覆写，缺失则逐项回落 `on-surface`。这样默认主题里五层同色，用户想给某一层做反差时再单独写。
- `on-primary` / `on-secondary` 用于实心按钮与选中态，`on-*-container` 用于低强调的容器块，两者不混用。
- `error` / `success` / `warning` 都是"实心色 + on-"的结构，状态标签、进度条、错误提示统一走这套。

**层次映射**

| 界面层 | 底色 | 前景色 |
|---|---|---|
| 窗口底 | `surface-container-lowest` | `on-surface-container-lowest` |
| 卡片外框 | `surface-container` | `on-surface-container` |
| 卡片内嵌块 / hover | `surface-container-high` | `on-surface-container-high` |
| 抽屉、菜单、对话框 | `surface-container-highest` + `shadow` | `on-surface-container-highest` |
| 正文 | `surface` | `on-surface` |
| 次要文字 | `surface` | `on-surface-variant` |

颜色是必需项，`shape`、`typography`、`spacing` 是可选扩展，缺失时回落默认主题的值。用户只改颜色就能达到"页面层次清楚"的目标。

**加载与回退**

- 内置一个 `default` 主题（含明暗两套），打包在 `src/themes/default.json`。
- 用户主题放在 `<appData>/themes/*.json`，启动时扫描；文件坏了不阻断启动，跳过并记 warning。
- **缺任一 scheme → 整份主题拒绝加载**，回落内置 `default`，并在设置里标灰、写明原因。宁可用默认色，也不要出现"深色模式下一片白"。
- 缺 token → 逐项回落到**内置 `default` 同 scheme** 的同名值，**绝不允许留空**。未知 token → 忽略。
- `$version` 保留，将来 token 改名时做迁移用。

**注入与应用**

- 主题编译成 CSS 自定义属性挂在 `:root`：`--dp-color-primary`、`--dp-color-surface-container-high`、`--dp-shape-radius-md` ……（`colors` 下每个 token 变 `--dp-color-<token>`，`shape` 下变 `--dp-shape-<token>`）
- 两个窗口是独立的 webview，各自加载"当前主题 + 当前 `colorMode`"；切换主题或切换明暗时 Rust 侧广播 `theme:changed`，两个窗口各自重新解析并注入。宠物窗口的气泡、右键菜单也用同一套 token。
- `system` 模式下前端监听 `matchMedia('(prefers-color-scheme: dark)')`；系统切换明暗时本窗口重新注入，同时调 `set_theme` 让原生控件（滚动条、输入框、原生菜单）跟着切——否则会出现界面是暗的、滚动条是亮的。
- 主题与明暗分别存 `settings.json` 的 `themeId` 与 `colorMode`，两者独立持久化。
- 卡片 Shadow DOM 里的插件通过 `var(--dp-color-*)` 取色——CSS 自定义属性会穿透 shadow 边界继承，不需要额外注入，§8.4.4 说的就是这条通道。
- 开发模式下对 `on-*` 与对应底色做一次对比度检查，低于 4.5:1 在控制台告警；生产不做。

### 8.8 跨平台策略

| 能力 | macOS | Windows | Linux |
|---|---|---|---|
| 透明无边框窗口 | 支持 | 支持 | 需合成器（compositor），部分环境黑底 |
| 置顶 | 支持 | 支持 | 依赖窗口管理器，部分 WM 不尊重 |
| 点击穿透 | 支持 | 支持 | 部分支持，需 spike |
| 系统托盘 | 支持 | 支持 | 需 `libayatana-appindicator`，GNOME 默认无托盘 |
| 钥匙串 | Keychain | Credential Manager | Secret Service，缺失时降级为本地加密文件 |
| 系统音频 | 仅脚本化播放器（AppleScript） | 完整（GSMTC） | 完整（MPRIS） |
| 开机自启 | LaunchAgent | 注册表 Run | `~/.config/autostart/*.desktop` |
| 打包 | `.dmg` + 公证 | `.msi` / NSIS + 代码签名 | `.deb` / `.AppImage` |

策略：

- **macOS + Windows 一等公民**：所有功能必须可用，透明窗口、置顶、托盘必须验证。
- **Linux 尽力支持**：托盘与点击穿透标记为"实验"；若合成器不支持透明，退化为纯色小窗口并在设置里提示。文档中公开这份降级表，别让用户以为坏了。
- 多显示器与 DPI：所有位置计算在 Rust 侧用逻辑像素，读 `monitor.scale_factor`。Windows 混合 DPI 下恢复位置时做 clamp，避免窗口跑到屏幕外。
- WebView 差异：CSS/JS 基线保守（见 §5）。动画在 Linux 上优先验证帧率，必要时切序列帧实现。
- **发布链路按"暂无签名证书"处理**：v1 在 macOS 上分发 `.dmg`（未公证，用户需右键打开）、Windows 上分发 NSIS 安装包（未签名，SmartScreen 会拦一次）。因此 v1 不做应用内自动更新——未签名的自动更新包在系统层面会被拦，写一个装不上的更新器不如不写。证书到位后只需要改 CI 与 updater 配置，不动代码。
- Linux v1 只保证 `.deb` 与 `.AppImage` 能起；系统集成（快捷键、托盘图标主题）不在验收范围。

### 8.9 文件与数据布局

```
<appData>/<identifier>/          # macOS: ~/Library/Application Support/com.example.desktoppet/
  settings.json              # 宿主设置（不含密钥）
  layout.json                # 面板网格布局 + 组件窗口的位置尺寸（windows 段）
  layout.json.bad            # 布局文件损坏时的备份，只在解析失败后出现
  themes/<id>.json           # 用户自定义主题（可选，扫描加载；每份含明暗两套）
  plugins/<pluginId>/...
  plugin-data/<pluginId>/
    data.json                # 该插件的全部结构化数据
    files/                   # 该插件的媒体文件
  logs/app.log
```

- 密钥只进系统钥匙串，绝不写进 `settings.json`。
- 写盘统一走 Rust 侧的原子写（临时文件 + rename），避免断电损坏。

## 9. 留给构建者的决定

- Rust 侧模块如何拆分（命令按域分组为 `window`、`plugin`、`settings`、`llm` 四个模块即可，不再细分）。
- 内置动画资源的具体数量（状态数、每个状态的 GIF 帧数与单帧尺寸）。
- 日志库、i18n 库、单元测试框架的具体选型。
- 网格碰撞压缩的具体参数（`preventCollision`、`compact` 模式）。
- 插件安装包的压缩格式细节。

## 10. 里程碑

1. **M1 骨架**：Tauri + Vue 工程，双窗口能起，透明宠物窗口显示一张静态图，点它打开面板。**（✅ 已完成）**
2. **M2 动画**：状态机 + GIF clip + 内置动画资源，点击/拖拽/待机切换可用。**（❌ 未开始，计划见 `plans/2026-12-03-pet-shell.md`；缺动画素材）**
3. **M3 面板**：网格布局、布局持久化、宿主卡片外框。**（✅ 已完成）**
4. **M4 插件**：清单扫描、blob 加载、`ctx` API、内置样例插件（番茄钟）跑通；`requestExpand()` 与卡片占位态（§8.3.3）一并落地。**（✅ 核心完成；`ctx.services`、`ctx.asset()`、命令、插件启停与开发者模式未做，随 M5 与设置页）**
5. **M5 服务**：storage / events / notify / pet / llm（含钥匙串与流式）。**（⚠️ 进行中，见 `plans/2026-12-03-m5-storage.md`）**

配套未开工：托盘与单实例已随 `plans/2026-12-03-shell-tray-lifecycle.md` 落地；设置界面（§8.6）与主题系统（§8.7）计划见 `plans/2026-12-03-settings-and-theme.md`。
6. **M6 设置与主题**：设置界面全部分组、插件管理、开机自启、主题 JSON 加载与切换。
7. **M7 发布**：三平台打包、未签名分发的安装说明、Linux 降级说明、关于页版本信息。签名与自动更新留到有证书时。

## 11. 风险

- **透明窗口 + 点击穿透的跨平台行为**是第一风险，必须在 M1 阶段用最小 demo 在三平台验证，不通过就调整方案（例如放弃点击穿透）。
- **blob URL 加载 ESM 在 Linux WebKitGTK 上的行为**需要早期验证，若不可用则改为自定义协议方案，会带来额外工作量。
- **插件无沙箱**带来的信任问题无法在技术上解决，只能靠安装提示与后续 iframe 演进。必须在产品文案上诚实。

## 12. 需要先做的验证（spike）

以下三条在写正式代码前各花不超过半天：

1. 最小 Tauri 工程：透明 + 无边框 + 置顶 + `startDragging` + `set_ignore_cursor_events`，在三平台各跑一次，记录实际表现。
2. 面板窗口内 `import(blobUrl)` 加载一个导出了 `activate()` 的 ESM，并在这个模块里通过 `ctx.asset()` 加载一张图片，验证 CSP 放行、asset 协议与 Linux 兼容性。
3. `grid-layout-plus` 在 8 列网格里做长短不一的矩形拖拽，验证压缩/碰撞行为是否可接受。
4. 组件窗口：同一个插件在两个 webview 里各 mount 一个实例，验证 `data.json` 经 Rust 单一副本读写时不会互相覆盖；并验证"关闭窗口 → 实例回到卡片重新 mount"这条转移路径不会漏掉 `dispose`。
