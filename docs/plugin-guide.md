# 桌面宠物插件开发指南

面向要写插件的人。读完这份可以做出一个能装进面板、跟着主题变色、能读写自己的数据、能叫宠物说话的小组件。

设计依据见 `docs/superpowers/specs/2026-12-03-desktop-pet-design.md`。

---

## 1. 先说三个词

| 词 | 意思 | 例子 |
|---|---|---|
| **插件** | 一个安装单元 | `com.you.pomodoro` 这个文件夹 |
| **组件** | 插件提供的一种界面单元，是**类型** | 清单里声明的那个 `pomodoro` |
| **组件实例** | 用户添加一次，网格里多出来的一个方块 | 面板里那两块番茄钟 |

- 一个插件可以声明多个组件，也可以一个组件都不声明（只提供命令）。
- 一个组件可以被添加成多个实例，互不相干。
- 「卡片」只是组件实例渲染出来的那个圆角方块，不是第四个概念。

**运行时调用次数**，记牢这个：

```
activate()        全插件一次
registerCard()    每个组件类型一次
mount()           每个实例一次
```

---

## 2. 完整示例插件

先看能跑起来的最小东西，再逐节展开。

### 2.1 目录

```
com.you.hello/
  manifest.json
  index.js
```

放这里（目录名是应用 identifier，不是产品名）：

| 平台 | 路径 |
|---|---|
| macOS | `~/Library/Application Support/com.qingyi.desktoppet/plugins/` |
| Windows | `%APPDATA%\com.qingyi.desktoppet\plugins\` |
| Linux | `~/.local/share/com.qingyi.desktoppet/plugins/` |

**推荐从设置页安装**：设置 → 插件 → `从目录安装…`，选中插件文件夹即可。宿主会把它整份复制到上面这个目录，并跳过 `node_modules` 与 `.git`。

- **覆盖安装**：同名（同 id）再装一次就是更新，旧目录会被替换，实例数据保留。改完插件代码重装一次、回面板就能看到新行为。
- **手动复制**：可以把文件夹直接拖进上面的路径，但宿主不会自动发现——重开设置页或重启应用才能看到。
- 装上但加载不了的新版本不会顶掉旧版本：复制完会先按扫描规则校验一遍，不通过就拒绝安装。

仓库里的 `plugins/` 下有三个可以直接装的示例：`com.desktoppet.pomodoro`（番茄钟）、`com.desktoppet.notes`（随手记）、`com.desktoppet.weather`（天气）。

macOS 上可以直接：

```bash
mkdir -p ~/Library/Application\ Support/com.qingyi.desktoppet/plugins/com.you.hello
```

### 2.2 manifest.json

```json
{
  "id": "com.you.hello",
  "name": "Hello",
  "version": "0.1.0",
  "author": "you",
  "description": "最小示例",
  "engines": { "pet": "^1.0.0" },
  "main": "index.js",
  "contributes": {
    "cards": [
      {
        "id": "hello",
        "title": "打个招呼",
        "defaultSize": "medium",
        "sizes": [
          { "id": "small",  "w": 1, "h": 1, "label": "小" },
          { "id": "medium", "w": 2, "h": 2, "label": "中" }
        ]
      }
    ]
  }
}
```

### 2.3 index.js

```js
export function activate(ctx) {
  ctx.registerCard('hello', {
    // 第二个参数是 CardContext；这里叫 card 是为了和外面 activate 的 ctx 区分
    mount(el, card) {
      // el 已经在 Shadow DOM 里，样式写在这内部就生效
      const style = document.createElement('style')
      style.textContent = `
        .root {
          width: 100%; height: 100%;
          display: grid; place-items: center;
          font-size: 14px;
          color: var(--dp-color-on-surface);
          cursor: pointer;
        }
      `

      const box = document.createElement('div')
      box.className = 'root'
      box.textContent = '你好'

      const onClick = () => {
        card.services.pet.say('被点了一下')     // 默认显示 4 秒
      }
      box.addEventListener('click', onClick)

      el.append(style, box)

      // 返回清理函数：卡片被删除时调用
      return () => {
        box.removeEventListener('click', onClick)
        style.remove()
        box.remove()
      }
    },
  })
}
```

把文件夹放到插件目录（推荐直接从设置页安装），回面板点标题栏的 `＋`，选"打个招呼"。

### 2.4 用 Vue / React 写

宿主**不提供**框架适配器，也没有 importmap：加载方式是 `import(blobUrl)`，`import 'vue'` 会直接失败。

想用框架，就把框架一起打进单文件产物里。代价是产物体积（Vue 运行时约 100KB），换来的是写组件的手感。手写 `mount` 返回清理函数也完全够用，`plugins/` 下的三个示例都是原生 DOM。

---

## 2.5 完整示例：带持久化的便签插件

Hello 那个例子没存东西。这个例子把持久化的三件事走全：读、写、清理。

### 目录

```
com.you.notes/
  manifest.json
  index.js
```

### manifest.json

```json
{
  "id": "com.you.notes",
  "name": "便签",
  "version": "1.0.0",
  "author": "you",
  "engines": { "pet": "^1.0.0" },
  "main": "index.js",
  "contributes": {
    "cards": [
      {
        "id": "notes",
        "title": "便签",
        "defaultSize": "medium",
        "sizes": [
          { "id": "small",  "w": 2, "h": 2, "label": "小" },
          { "id": "medium", "w": 3, "h": 3, "label": "中" },
          { "id": "large",  "w": 4, "h": 5, "label": "大" }
        ]
      }
    ]
  }
}
```

### index.js

```js
export function activate(ctx) {
  ctx.registerCard('notes', { mount })
}

function mount(el, ctx) {
  const box = document.createElement('div')
  box.style.cssText = 'width:100%;height:100%;display:flex;flex-direction:column;gap:6px;'

  const ta = document.createElement('textarea')
  ta.placeholder = '写点什么…'
  ta.style.cssText = `
    flex: 1; width: 100%; resize: none; border: none; outline: none;
    background: transparent; color: var(--dp-color-on-surface);
    font: inherit; line-height: 1.5;
  `

  const tip = document.createElement('div')
  tip.style.cssText = 'font-size:11px;color:var(--dp-color-on-surface-variant);text-align:right;'

  box.append(ta, tip)
  el.append(box)

  // 1) 读：mount 之前数据已经加载好了，直接取
  ctx.services.storage.get('text').then(v => { ta.value = v ?? '' })

  // 2) 写：停止输入 500ms 后才存，不是每敲一个键都写
  let timer = null
  const save = async () => {
    await ctx.services.storage.set('text', ta.value)
    tip.textContent = `已保存 ${new Date().toLocaleTimeString()}`
  }
  const onInput = () => {
    clearTimeout(timer)
    tip.textContent = '编辑中…'
    timer = setTimeout(save, 500)
  }
  ta.addEventListener('input', onInput)

  // 3) 清理：卡片被删除时，把没存完的补一次
  return () => {
    clearTimeout(timer)
    save()
    ta.removeEventListener('input', onInput)
    box.remove()
  }
}
```

### 数据最后长这样

`<appData>/plugin-data/com.you.notes/data.json`：

```json
{
  "$version": 1,
  "shared": {},
  "instances": {
    "inst_7f3a": { "text": "买牛奶\n周五交报告" },
    "inst_a12c": { "text": "读书笔记：第三章" }
  }
}
```

**用户加两张便签，就是两个 `instances` 段，各写各的。** 删掉其中一张，它那段数据还在（能撤销），卸载插件时整份删除。

### 这里用到的四条规则

| 你在做什么 | 用什么 | 为什么 |
|---|---|---|
| 读笔记 | `ctx.services.storage.get('text')` | `mount` 里可以直接取，数据早就加载好了 |
| 存笔记 | `ctx.services.storage.set('text', ...)` | 只改内存，宿主 400ms 后自动落盘 |
| 防止写太频 | `setTimeout` 防抖 500ms | `set` 是内存操作，但每次都会让宿主重写整个文件 |
| 删掉卡片后数据还在 | 不用你管 | 宿主保留 `instances` 段，撤销即可回来 |

### 几个变体

**想让两张便签共享同一份笔记？** 那就不是"两张便签"，而是一个列表组件。用 `sharedStorage`：

```js
await ctx.services.sharedStorage.set('notes.text', ...)
```

但注意：这会让该插件的**所有**组件共享，不只是便签。前缀约定见 §8.2。

**想给便签加图片附件？** 文件存 `files`，storage 里只存文件名：

```js
const [picked] = await ctx.services.files.pick({ accept: ['image/*'] })
if (picked) {
  const images = (await ctx.services.storage.get('images')) ?? []
  images.push(picked.name)                       // 存名字，不存内容
  await ctx.services.storage.set('images', images)
}
```

**想做"最近编辑时间"？** 别每一秒写一次，存时间戳就够了：

```js
await ctx.services.storage.set('updatedAt', Date.now())
```

---

## 3. 清单字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 反向域名式，全局唯一，也是存储命名空间 |
| `name` | 是 | 显示名。**添加抽屉里就是你那一组的分组标题**，写得短一点（超过 8 个字会被截断） |
| `version` | 是 | 插件自己的语义化版本 |
| `author` | 否 | 作者名 |
| `description` | 否 | 一句话说明 |
| `engines.pet` | 否 | 兼容的宿主版本范围，如 `^1.0.0`。**目前只是元信息，不做校验** |
| `main` | 是 | 入口文件，相对插件目录的单文件 ESM，缺省 `index.js` |
| `icon` | 否 | 图标文件名，设置页里显示 |
| `contributes.cards[]` | 否 | 对外提供的组件 |
| `contributes.commands[]` | 否 | 命令元信息 |

### 3.1 卡片声明：档位，不是自由尺寸

```json
{
  "id": "pomodoro",
  "title": "番茄钟",
  "defaultSize": "medium",
  "sizes": [
    { "id": "small",  "w": 2, "h": 2, "label": "小" },
    { "id": "medium", "w": 3, "h": 4, "label": "中" },
    { "id": "large",  "w": 4, "h": 5, "label": "大" }
  ]
}
```

- `w`/`h` 是**网格单位**，不是像素。
- **用户不能拖成任意尺寸，也不能在添加之后换档**。添加抽屉里一个档位一项，点了哪个就以哪个尺寸落地，此后锁定。这是刻意的：任意尺寸意味着几百种组合，你没法每种都设计好；而中途换档等于重新 `mount`，你内存里的状态会丢。
- `sizes` 至少一项。只给一项 = 固定尺寸卡片，完全合法。
- 建议 **2–3 档，不要超过 4 档**。档位越多，你越不可能把每一档都认真设计。
- `defaultSize` 必须是某个档位的 `id`，写错时取第一档。
- `label` 是可选的自述字段（`小 / 中 / 大`），**不在界面上显示**。添加抽屉里每个档位一律按 `w×h` 标注，因为同一个「中」在你和别人的插件里占的格子不一样多，用户只认格子数。写不写随你，写了也只给读代码的人看。
- **档位 `id` 发布后不能改也不能删**：用户的布局存的是 id，不是宽高。删掉某一档，用这一档的卡片会被回落成 `defaultSize`，用户会看到一个自己没选过的尺寸。
- `title` **只出现在添加抽屉和设置页的列表里**——卡片本身没有标题栏，界面上看不到它。

### 3.2 网格单位换算

面板固定 8 列，**行高恒等于列宽**，所以单元格永远是正方形。

```
列宽 colW = (网格可用宽度 - 间距 × 7) ÷ 8
卡片外廓宽 = colW × w + 间距 × (w - 1)
卡片外廓高 = colW × h + 间距 × (h - 1)
卡片内容区 = 外廓 - 20px        // 无边框，内边距 10px × 2
```

默认面板 900 宽时，可用宽度 = 900 − 8×2（网格内边距）= 884，于是：

```
colW = (884 - 8×7) ÷ 8 = 103.5
```

| 尺寸 | 外廓 | 内容区 | 适合 |
|---|---|---|---|
| 1×1 | 104×104 | 84×84 | 一个图标、一个数字、一个开关 |
| 2×1 | 215×104 | 195×84 | 一行文字 + 图标 |
| 2×2 | 215×215 | 195×195 | 小型列表 |
| 3×3 | 327×327 | 307×307 | 常规功能 |

**注意**：上面的像素值只在 900 宽时成立。面板宽度变化时 `colW` 跟着变（最小 720 宽时约 81，1200 宽时约 137），卡片会等比放大缩小。所以**不要按像素设计布局**，用容器查询和 `cols`。

### 3.3 命令声明

```json
{ "contributes": { "commands": [{ "id": "pomodoro.start", "title": "开始专注" }] } }
```

只是元信息，**界面里没有命令入口**：没有命令面板，也没有宠物右键菜单。命令只有被显式调用才执行——插件自己调 `services.commands.run('com.you.pomodoro:pomodoro.start')`，或者某个卡片按钮里调。

实际行为要在 `activate` 里注册：

```js
ctx.registerCommand('pomodoro.start', () => { /* ... */ })
```

需要提醒的是：清单里的 `contributes.commands` 目前**读不到前端**（Rust 侧的清单结构只解析 `cards`），所以别指望靠它生成菜单；能不能跑，只取决于 `registerCommand` 有没有执行。

---

## 4. 生命周期

```
安装 → 扫描清单（只读，不执行代码）
                    ↓
        用户添加卡片 → 加载 index.js → activate(ctx)
                                        ↓
                                   mount(el, ctx)  × 实例数
                                        ↓
        删除某个实例 ────────────────→ 该实例的 dispose
                                        ↓
        删除最后一个实例 ─────────────╳ 插件不卸载，就地待命
                                        ↓
        禁用插件 / 关闭面板 / 手动重载 → 插件级 dispose
```

两条铁律：

**`activate()` 全插件只跑一次。** 在这里注册组件和命令、订阅全局事件。

**`mount()` 每个实例各跑一次。** 实例状态（计时器、滚动位置、表单输入）必须放在 `mount` 里。

```js
// 错误：两个番茄钟共用一个秒
export function activate(ctx) {
  let seconds = 0                 // ← 插件级，所有实例共享
  ctx.registerCard('pomodoro', { mount(el) { /* 用 seconds */ } })
}

// 正确：每个实例一份
export function activate(ctx) {
  ctx.registerCard('pomodoro', {
    mount(el) {
      let seconds = 0             // ← 实例级
    },
  })
}
```

**一个容易误解的点**：删光所有实例**不会**卸载插件。宿主会保留 `activate` 的成果，直到用户禁用插件、关闭面板窗口、或在设置里点"重新加载"。所以你不用为"实例数归零"做特殊处理，但也别在 `activate` 里挂一个永远不清理的定时器。

`mount` 返回的函数在该实例被删除时调用。用返回值，不要依赖 `ctx.onDispose`——两者都行，返回值更不容易漏。

---

## 5. API 参考

### 5.1 `activate(ctx)`

```ts
interface PluginContext {
  pluginId: string
  version: string
  registerCard(id: string, card: CardModule): void
  registerCommand(id: string, run: () => void | Promise<void>): void
  services: Services
  log: Logger
  onDispose(fn: () => void): void
}

export function activate(ctx: PluginContext): void | (() => void)
```

可以返回一个清理函数，等价于 `ctx.onDispose(fn)`。

**`PluginContext` 没有 `instanceId`**。在 `activate` 里调 `ctx.services.storage` 会抛错——实例级存储只在 `CardContext` 上有。插件级的持久化用 `ctx.services.sharedStorage`（见 §8）。

### 5.2 `mount(el, ctx)`

```ts
interface CardModule {
  mount(el: HTMLElement, ctx: CardContext): (() => void) | void
}

interface CardContext {
  pluginId: string
  cardId: string
  instanceId: string
  instanceIndex: number     // 同组件的第几个实例，从 0 开始
  size: CardSize
  onResize(cb: (size: CardSize) => void): () => void
  theme: ThemeAccess
  services: Services
  asset(path: string): string
  log: Logger
  onDispose(fn: () => void): void
}

interface CardSize {
  sizeId: string   // 当前档位 id，用它决定渲染哪一套版式
  width: number    // CSS 像素
  height: number
  cols: number     // 占了几列（1–8）
  rows: number     // 占了几行
}
```

**`el` 是什么**：宿主在卡片外框内创建了 Shadow DOM，并往里放了一个满尺寸的 `<div>`，`el` 就是它。

推论：

- 你往 `el` 里挂的样式**天然隔离**，不会漏到外面，外面的全局样式也进不来。
- **不要再 `el.attachShadow()`**，画在 `el` 内部就行。
- `el` 已经是最终尺寸，不用等 `requestAnimationFrame` 再测量，也不会有"首帧宽高是 0"的问题。

`mount` 返回清理函数，在该实例被删除或插件卸载时调用。返回它，别只写 `ctx.onDispose`。

---

## 6. 尺寸：档位制

**用户不能把卡片拖成任意尺寸**，只能在你在 `sizes` 里声明的几档之间切换。这是刻意的设计：8 列 × 无限行有几百种组合，你没法每种都设计好，实际结果一定是糊一个百分比布局，中间尺寸难看成什么样全凭运气。

### 6.1 按档位分支（主要做法）

`ctx.size.sizeId` 就是当前档位，直接分派给不同实现：

```js
function renderSmall(el, ctx) {
  el.innerHTML = '<div class="big-number">25</div>'
  return () => { el.innerHTML = '' }
}

function renderMedium(el, ctx) {
  // 数字 + 两行待办
}

function renderLarge(el, ctx) {
  // 数字 + 完整列表 + 设置入口
}

const RENDERERS = { small: renderSmall, medium: renderMedium, large: renderLarge }

export function activate(ctx) {
  ctx.registerCard('pomodoro', {
    mount(el, card) {
      const render = RENDERERS[card.size.sizeId] ?? renderMedium
      return render(el, card)
    },
  })
}
```

三份实现完全独立。**不用写"从 2×2 变成 4×3 时怎么迁移 DOM"**——宿主会先调旧的 cleanup 再调新的 mount。

### 6.2 容器查询（档位内部的微调）

同一个档位在不同面板宽度下，像素尺寸仍然不同：面板 720 宽时"中"档约 244×244，1200 宽时约 411×411。所以档位内部还要能调：

```css
.extra { display: none; }

@container (min-width: 300px) {
  .extra { display: block; }
}
```

宿主给内容容器设了 `container-type: size`，由浏览器原生重算，不经过 JS，不抖不掉帧。**能靠 CSS 解决的一律靠 CSS。**

### 6.3 `onResize`（少数情况）

窗口被拉宽、或档位切换时触发，节流 100ms。主要用来处理"同一档位、面板变得很宽"这类情况。

```js
const off = ctx.onResize(size => {
  chart.resize(size.width, size.height)
})
// 记得在 cleanup 里调 off()
```

- 拖动卡片**位置**不会触发它（位置不影响尺寸）。
- 拖动窗口的过程中不推送，松手后才推——否则你每帧重排，面板会卡。
- 不调返回的 `off()` 会一直持有回调，卡片删除后仍可能被调用。

### 6.4 切换档位时会发生什么

```
用户点"大" → 调旧档位的 cleanup → 用同一个 instanceId、新的 size 调 mount
```

- **`instanceId` 不变，存储不变**，`storage` 里的数据还在。
- **纯内存状态会丢**：没提交的输入、滚动位置、展开的面板。切换尺寸是低频操作，可接受。
- 所以别把重要状态只放在内存里，该存 `storage` 就存。

### 6.5 `cols` / `rows` 还要用吗

`sizeId` 已经告诉你档位了，多数时候不需要。但如果你有"占 4 列时排两列"这类逻辑，用 `cols` 比用像素稳定——用户换显示器或改缩放时 `cols` 不变而 `width` 会变。

---

## 7. 主题

### 7.1 直接写 CSS 变量（推荐）

宿主把主题编译成 CSS 自定义属性，Shadow DOM 会继承，你什么都不用做：

```css
.panel-block {
  background: var(--dp-color-surface-container-high);
  color: var(--dp-color-on-surface);
  border-radius: var(--dp-shape-radius-sm);
  padding: 8px;
}
```

上面这种写法是**卡片内部的分区块**，不是卡片本身——卡片底色由宿主画，见 §9。

### 7.2 颜色 token 清单

| token | 用途 |
|---|---|
| `primary` / `on-primary` | 强调色、实心按钮 |
| `primary-container` / `on-primary-container` | 低强调的强调色块 |
| `secondary` / `on-secondary` | 次级强调 |
| `secondary-container` / `on-secondary-container` | 次级色块 |
| `surface` / `on-surface` | 正文与底色 |
| `on-surface-variant` | 次要文字、说明文字 |
| `surface-container-lowest` | 窗口最底层 |
| `surface-container-low` | 略高于窗口底 |
| `surface-container` | **卡片底（宿主用这个）** |
| `surface-container-high` | 卡片内分区、hover 态 |
| `surface-container-highest` | 抽屉、菜单、弹层 |
| `on-surface-container-lowest` … `on-surface-container-highest` | 各层对应的前景色 |
| `outline` | 确实需要描边时（能不用就不用） |
| `outline-variant` | 极弱的分隔 |
| `error` / `on-error` / `error-container` / `on-error-container` | 错误态 |
| `success` / `on-success` | 成功态 |
| `warning` / `on-warning` | 警告态 |
| `scrim` / `shadow` | 遮罩、投影 |

形状 token：`radius-sm`（8px）、`radius-md`（14px）、`radius-lg`（20px）。

CSS 变量名规则：`--dp-color-<token>`、`--dp-shape-<token>`。例如 `--dp-color-on-surface-variant`、`--dp-shape-radius-md`。

**`on-surface-container-*` 的回落**：这五个可以单独覆写，主题里没写就逐项回落到 `on-surface`。所以你用 `var(--dp-color-on-surface-container-high)` 一定拿得到值，不用准备兜底。

### 7.3 在 JS 里取色值

canvas、图表库拿不到 CSS 变量，用 `ctx.theme`：

```ts
interface ThemeAccess {
  getColor(token: string): string        // 当前实际色值，如 '#8AB4F8'
  scheme(): 'light' | 'dark'
  onChange(cb: () => void): () => void
}
```

```js
const accent = ctx.theme.getColor('primary')

const off = ctx.theme.onChange(() => {
  draw(ctx.theme.getColor('primary'))    // 主题或明暗变了，重绘
})
```

- `getColor` 返回的是**解析后的色值**（已考虑当前明暗），不是 `var(...)` 字符串。拿不到该 token 时返回空字符串并记 warning，不抛异常。
- 同一个 token 在浅色和深色下是两个值，所以切主题必须重绘——这就是 `onChange` 存在的理由。

---

## 8. 基础服务

`ctx.services` 是插件能碰到的全部宿主能力，没有别的。

**当前实现状态**：已经能用的是 `storage`、`sharedStorage`、`files`、`events`、`pet`、`notify`、`commands`（见 8.1–8.8）。本节其余服务（`audio`、`llm`）是已定稿的接口，随 M5 逐个落地；没落地之前 `ctx.services` 上就没有那个字段，取到的是 `undefined`，别写 `try/catch` 去猜——直接判断字段在不在。

### 8.1 `storage` — 实例级存储

```ts
interface Storage {
  get<T = unknown>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  remove(key: string): Promise<void>
  keys(): Promise<string[]>
  clear(): Promise<void>
}
```

```js
await card.services.storage.set('elapsed', 42)
const v = await card.services.storage.get('elapsed')   // 42
await card.services.storage.remove('elapsed')
const all = await card.services.storage.keys()
await card.services.storage.clear()
```

- 自动按 `instanceId` 隔离。两个番茄钟各存各的。
- **值必须可 JSON 序列化**。函数、DOM 节点、循环引用会 reject。
- `value` 传 `undefined` 等价于 `remove`。**读回来区分不出 `null` 和"没有这个 key"**，两者都是 `undefined`，所以别把 `null` 当"已清空"的标记，用 `keys()` 或另一个字段判断。
- **`set` 立即生效**：连续 `set('a', 1)` 再 `get('a')` 拿到 1，不用等落盘（宿主是内存操作 + 400ms 防抖写文件）。
- **配额**：单个值序列化后 ≤ 256KB，单插件 `data.json` 合计 ≤ 1MB。超了 reject 并给 `QUOTA_EXCEEDED`，绝不静默截断。
- **删除组件实例后数据保留**（方便撤销和重新添加），卸载插件时才整份删除。长期用下来会堆积，用户可以在设置 → 插件里点"清理已删除实例的数据"。

**存储位置**（不用记，但排障时有用）：

```
<appData>/plugin-data/<pluginId>/
  data.json      { "$version": 1, "shared": {...}, "instances": { "<instanceId>": {...} } }
  files/         媒体文件
```

**落盘是异步的，所以写的时候要克制。** `set` 只改内存，真正的写盘由宿主防抖合并（400ms，最长等 3 秒），退出或关闭面板时强制写入。由此有几条实用结论：

- `mount` 之前数据已经加载完毕，你可以在 `mount` 里直接 `await get(...)`，不用处理"还没读出来"的状态。
- **别拿 storage 当计数器**。每跑一秒就 `set('elapsed', n)` 会让整份文件反复重写。存起点不存当前值：

```js
// 好：写一次，运行时自己算
await ctx.services.storage.set('startedAt', Date.now())
const left = duration - (Date.now() - startedAt)

// 差：每秒写一次
setInterval(() => ctx.services.storage.set('elapsed', n++), 1000)
```

- 进程被强杀时，最多丢最近 400ms（或 3 秒内最后一次）的写入。需要"绝对不能丢"的数据，别指望它，得让用户手动确认。

`schema` 版本自己管，宿主不认识你的数据结构、不做迁移：

```js
const schema = (await card.services.storage.get('_schema')) ?? 1
if (schema < 2) {
  // 自己把旧数据迁到新结构
  await card.services.storage.set('_schema', 2)
}
```

### 8.2 `sharedStorage` — 插件级存储

接口和 `storage` **完全相同**，区别只是作用域：所有实例共享同一份。

```js
await ctx.services.sharedStorage.set('defaultDuration', 25)
```

因为 `sharedStorage` 在 `PluginContext` 上也有，所以可以在 `activate` 里用——`storage` 不行。

**默认用 `storage`。** 只有确实需要跨实例共享时才用 `sharedStorage`——反过来会让用户删掉一个组件时顺手清空另一个的数据。

**只有两级，没有"组件级"。** 如果你想让同一个组件的多个实例共享某个配置（比如天气组件的"显示未来三天"开关，两块都该一致），用 key 前缀自己在 `sharedStorage` 里分：

```js
const KEY = (k) => `weather.${k}`          // 按组件名加前缀
await ctx.services.sharedStorage.set(KEY('unit'), 'celsius')
```

宿主不认识这个约定，写错了会串到该插件的其他组件上去。统一用 `<组件id>.<key>` 的格式，并且别在别的组件里复用同一个前缀。

### 8.3 `files` — 图片、音频、视频

**storage 只能存 JSON，装不下二进制。** 图片、音视频落成文件，storage 里只存文件名。

**存名字时必须原样存 `save()` 返回的 `name`**，不要自己拼、不要改名。宿主靠"storage 里出现过的名字"判断哪些文件还在用；自己拼的文件会被当成未引用，清理时删掉。

```ts
interface PickedFile {
  name: string      // 复制进私有目录后的文件名
  size: number      // 字节
  mime: string
  url: string       // 可直接给 <img src> / <video src>
}

interface FileService {
  pick(opts?: { accept?: string[]; multiple?: boolean }): Promise<PickedFile[]>
  save(blob: Blob, opts?: { ext?: string }): Promise<PickedFile>
  url(name: string): string
  list(): Promise<{ name: string; size: number }[]>
  remove(name: string): Promise<void>
  usage(): Promise<{ bytes: number; limitBytes: number; fileCount: number }>
}
```

```js
const picked = await card.services.files.pick({ accept: ['image/*'] })
if (picked.length === 0) return          // 用户取消了，返回空数组，不是 null
await card.services.storage.set('cover', picked[0].name)

// 渲染
const cover = await card.services.storage.get('cover')
if (cover) img.src = card.services.files.url(cover)
```

三种媒体来源别混：

| 来源 | 怎么拿 URL | 说明 |
|---|---|---|
| 插件自带 | `ctx.asset('img/bg.png')` | 只读，随插件包分发 |
| 远程 | 直接写 `https://...` | 不需要接口，但用户可能离线 |
| 用户本地 | `files.pick()` | 宿主复制一份到私有目录，返回新文件名和可用 URL |

限制：

- 单文件 ≤ 50MB，每插件合计 ≤ 200MB。
- 文件名不能带路径分隔符或 `..`，越界直接 reject。
- `pick()` 拿的是**副本**：用户之后删原文件不影响你，但你也不用它了记得 `remove()`。
- 别把 base64 塞进 storage，配额立刻见底。
- 视频拖进度条依赖 asset 协议的 Range 支持，支持不好时大视频只能整段加载。

### 8.3.1 运行时生成的文件

截屏、录音、导出图表、下载封面——都是先拿到 `Blob` 再交给 `save()`：

```js
// canvas 截图
const blob = await new Promise(r => canvas.toBlob(r, 'image/png'))
const file = await ctx.services.files.save(blob)
await ctx.services.storage.set('lastShot', file.name)   // 原样存名字

// 录音
const recorder = new MediaRecorder(stream)
const chunks = []
recorder.ondataavailable = e => chunks.push(e.data)
recorder.onstop = async () => {
  const f = await ctx.services.files.save(new Blob(chunks, { type: 'audio/webm' }))
  await ctx.services.storage.set('lastClip', f.name)
}
```

**文件名不要自己拼。** 宿主生成的格式是 `<instanceId>-<时间戳>-<4位随机>.<ext>`，扩展名从 `blob.type` 推断，推断不出用 `.bin`，可以用 `save(blob, { ext: 'webm' })` 指定。

宿主生成名字同时解决三件事：路径穿越、重名冲突、**按实例回收文件**（文件按实例分子目录）。

**一条硬要求**：`save()` 返回的 `name` **必须原样存进 storage**，不要自己拼、不要改写。设置里有个"清理未引用的文件"功能，它靠扫描你 `data.json` 里的字符串值和磁盘文件比对来找出垃圾。自己拼名字的文件，宿主认不出来，会被当成垃圾列出来。

**配额自查**：

```js
const { bytes, limitBytes, fileCount } = await ctx.services.files.usage()
if (bytes > limitBytes * 0.8) {
  await ctx.services.files.remove(oldest)
}
```

超限时 `save()` 直接 reject，宿主**不会**替你淘汰旧文件——删哪个是你的事。

**生命周期**：删除组件实例时文件保留（和 storage 一致，配合撤销）；卸载插件时整个目录删除；设置里可以手动清理孤儿文件。宿主**不做自动 GC**，因为误删的代价比省几百 MB 大得多。

### 8.4 `events` — 窗口内事件

```js
const off = ctx.services.events.on('pomodoro:tick', payload => { /* ... */ })
off()                                        // 取消订阅，on 的返回值就是它

ctx.services.events.off('pomodoro:tick', handler)   // 也可以按函数取消
ctx.services.events.emit('pomodoro:tick', { left: 30 })
```

只在当前窗口内广播。插件之间可以通信，但别假设对方一定存在。

### 8.5 `pet` — 控制桌宠

```js
await ctx.services.pet.play('happy')            // 请求切动画状态
ctx.services.pet.say('专注结束，休息一下')       // 气泡，默认 4000ms
ctx.services.pet.say('马上开始', 2000)          // 指定时长
```

`play()` **不保证生效**。状态机按优先级裁决：目标状态优先级低于当前状态就一律丢弃（`interruptible` 只在优先级相等时才起作用）。所以"叫宠物开心一下"可能什么都不发生——这是正常的，不要当失败处理。

### 8.6 `notify` — 系统通知

```js
ctx.services.notify.notify({ title: '专注结束', body: '休息五分钟' })
```

用户没给通知权限时降级为面板内提示，不抛错。

### 8.7 `log`

```js
ctx.log.debug('tick')
ctx.log.info('started')
ctx.log.warn('api slow', { ms: 3200 })
ctx.log.error('failed', err)
```

自动带 `pluginId` 前缀，写进滚动日志文件，用户可在设置里导出。

### 8.8 `commands` — 调用命令

```js
await ctx.services.commands.run('com.you.pomodoro:pomodoro.start')
const list = ctx.services.commands.list()    // 已注册的完整 id 列表
```

### 8.9 `audio` — 系统音频（按平台降级）

```ts
interface NowPlaying {
  title: string
  artist: string
  album: string
  artworkUrl: string | null
  appName: string
  durationMs: number
  positionMs: number
  isPlaying: boolean
}

type AudioResult = { ok: true } | { ok: false; reason: 'unsupported' | 'no-session' | 'blocked' }
```

```js
const now = await ctx.services.audio.nowPlaying()   // 没有播放时返回 null

const off = ctx.services.audio.subscribe(info => { /* 换歌、暂停、恢复时触发 */ })

await ctx.services.audio.toggle()
await ctx.services.audio.next()
await ctx.services.audio.previous()
await ctx.services.audio.seek(60000)
```

- 控制类方法返回 `AudioResult`。`reason` 可能是 `'unsupported'`（平台不支持）、`'no-session'`（没有播放器）、`'blocked'`（权限被拒）。**自己决定要不要提示用户，宿主不弹窗。**
- `subscribe` 只在"换歌 / 暂停 / 恢复"时触发，节流到最多 1 秒一次。**播放进度不推送**——拿 `positionMs` 加本地时间自己推算。
- macOS 上只有可脚本化的播放器（Music、Spotify）能读到信息，其余返回 `null`。不要假设一定有数据。

### 8.10 `llm` — 大模型

```js
const reply = await ctx.services.llm.chat([
  { role: 'user', content: '用一句话解释番茄工作法' },
])

const models = await ctx.services.llm.models()

const abort = ctx.services.llm.stream(
  [{ role: 'user', content: '写一段 50 字的介绍' }],
  { model: 'gpt-4o-mini' },
  delta => append(delta),          // 每收到一段文本调用一次
)
abort()                            // 中断这次请求
```

请求由宿主 Rust 侧发出，API Key 存在系统钥匙串里，插件拿不到也传不了。用户没配置 Key 时 reject，错误信息会说明。

---

## 9. 视觉规范

**卡片是纯色、无边框的。**

宿主已经把卡片的背景、圆角、内边距（10px）、hover 反馈画好了，你只往里面填内容。具体约束：

- **不要**给根节点设 `background`、`border`、`box-shadow`——宿主用它们表达 hover / 拖动 / 加载态，你盖上去会打架。
- **不要**画 `1px solid` 分隔线。要做分区，用 `background: var(--dp-color-surface-container-high)` 铺一块更高的实底。
- **不要**用渐变。这套界面是纯色的。
- **不要**给根节点再加 padding，宿主已经给了 10px。你只需要 `width: 100%; height: 100%`。
- 圆角一律用 `--dp-shape-radius-sm` 或 `md`，别写死 px。
- 文字用 `on-surface` / `on-surface-variant` / 对应的 `on-surface-container-*`；放在 `primary` 实底上的文字用 `on-primary`。别自己调深浅。

内部元素的层次（由深到浅）：

```
卡片底（宿主给）        surface-container
分区 / 内嵌块           surface-container-high
可点击的浮层            surface-container-highest
```

**面板有两种模式**：浏览态内容可正常交互；编辑态下宿主会给你的内容层加 `pointer-events: none` 并降透明度，此时组件收不到任何事件。这是预期行为，不要试图绕过。

---

## 10. 构建与打包

用 Vite 库模式，输出单个 ESM：

```js
// vite.config.js
import vue from '@vitejs/plugin-vue'

export default {
  plugins: [vue()],
  build: {
    lib: { entry: 'src/index.js', formats: ['es'], fileName: () => 'index.js' },
    rollupOptions: {
      output: { inlineDynamicImports: true },
      // 可选：想让产物更小，可以不打包 vue，由宿主提供
      // external: ['vue'],
    },
  },
}
```

要求与选择：

- **产物必须是单文件**，不能有 sibling chunk。宿主用 `import()` 加载一个 blob，多文件会 404。
- 单文件大小上限 8MB。
- `vue` 打不打包都行：自带更稳（不依赖宿主版本），不打包更小。若不打包，构建时加 `external: ['vue']`，运行时由宿主的 importmap 解析。
- **CSS 内联进 JS**：不要单独产出 `.css` 文件，宿主不会帮你加载。Vite 默认会把 SFC 的样式抽成独立文件，用 `build.cssCodeSplit: false` 加一个小插件把它 inject 进 DOM，或者在 `mount` 里手动创建 `<style>`（`el` 在 Shadow DOM 内，插进去就只作用于这张卡片）。
- 打包完把 `dist/index.js` 和 `manifest.json`（连同 `icon.png` 等资源）一起放进插件目录。

---

## 11. 调试

没有 dev server 入口：`main` 必须是插件目录内的相对路径，绝对路径和 `http://` 都会被拒绝。

日常循环是：

1. 改插件目录里的源码。
2. 设置 → 插件 → `从目录安装…`，再选一次同一个文件夹（同名即覆盖更新）。
3. 回面板——卡片会重新挂载，跑的是新代码。

日志：`ctx.log.*` 会打到面板窗口的开发者工具，同时写进日志文件。设置 → 关于 → 打开日志目录。

---

## 12. 权限与信任

**第一版没有沙箱。** 插件和宿主跑在同一个 WebView 里，能访问任意 DOM、能调用宿主的任意 Tauri 命令——也就是说，**能读写你的文件、能发网络请求**。

这是刻意的取舍：换来的是插件开发极简单，不需要学一套 RPC 协议。代价是用户必须信任装的每一个插件。

所以：

- 安装第三方插件时，宿主会明确提示"此插件可访问你的文件与网络"。
- 插件不要做用户没预期的事。读系统音频、发网络请求、存文件，都要在描述里写清楚。
- 将来会引入 iframe 沙箱 + RPC，届时 `ctx.services` 会换成消息传递，**你的业务代码不需要改**——这也是为什么所有能力都必须走 `ctx`，不许直接 `import` 宿主内部模块。

---

## 13. 已知限制

| 限制 | 说明 |
|---|---|
| 只能是前端 JS | 做不到原生能力；要用 Rust 得改宿主 |
| 单文件产物 | 不支持多 chunk、动态 import 分包 |
| 资源要用 `ctx.asset()` | 相对路径在 blob 模块里失效，`new Image().src = './a.png'` 拿不到文件 |
| 不能用宿主组件库 | 视觉统一靠 CSS 变量，不靠共享组件 |
| storage 存不了二进制 | 图片/音视频走 `files`，单文件 50MB、每插件 200MB |
| 只能访问自己的文件目录 | 读不到用户磁盘任意路径，`pick()` 是唯一入口且拿的是副本 |
| 不能存密钥 | 插件拿不到系统钥匙串，敏感值要让用户在设置里配 |
| 命令没有界面入口 | 只能由插件自己或卡片按钮通过 `services.commands.run` 触发 |
| macOS 音频受限 | 只覆盖可脚本化播放器 |

---

## 14. 常见问题

**卡片一片空白？**
先看控制台。常见原因：`mount` 没往 `el` 里塞东西、根节点没设 `height: 100%`。

**样式不生效？**
你在 Shadow DOM 里，外部样式表管不到。样式要插进 `el` 内部（`el.append(styleEl)`）。

**图片加载失败？**
用 `ctx.asset('icon.png')` 拿 URL。相对路径在 blob 模块里没有 base URL，必然失败。

**两个实例互相干扰？**
实例状态写进 `activate` 闭包了，或者挂在 `CardModule` 的字段上（`this.timer`）。挪到 `mount` 的局部变量里。

**主题变了颜色没变？**
用了硬编码颜色。换成 `var(--dp-color-*)`；canvas 场景用 `ctx.theme.getColor()` 并订阅 `onChange`。

**在 `activate` 里存不了数据？**
`ctx.services.storage` 需要 `instanceId`，只在 `CardContext` 上有。插件级持久化用 `sharedStorage`。

**用户想要另一个尺寸，我怎么保住他的数据？**
尺寸在添加时定型，用户只能"删掉这张、按另一档重新添加"，那是一个新的 `instanceId`，旧数据不会自动跟过来。所以凡是用户会舍不得丢的东西（草稿、清单），都写进 `storage` 而不是只留在内存里——重新添加时你才知道该从哪里读回来。要跨实例共享，用 `sharedStorage`。

**删光卡片后我的定时器还在跑？**
正常，插件不会被卸载。把定时器的清理写进 `mount` 返回的函数里，别写在 `activate` 的 `onDispose` 里。

**改了代码没生效？**
重装一次同目录（设置 → 插件 → 从目录安装），再回面板；卡片重新挂载时才会跑新代码。
