# 桌面宠物插件开发指南

面向要写插件的人。读完这份，你能做出一个能装进面板、跟着主题变色、读写自己的数据、叫宠物说话、必要时弹独立窗口的小组件。

逐成员的签名与降级行为在 [`docs/plugin-api.md`](plugin-api.md)，这份只管"照着做"。

---

## 1. 三分钟上手

### 1.1 先看能跑的

仓库里有五个可以直接读的起点：

- [`examples/hello-plugin/index.js`](../examples/hello-plugin/index.js)：最小插件，验证"扫描 → 加载 → `activate` → `mount`"整条链路。
- [`plugins/com.desktoppet.pomodoro/index.js`](../plugins/com.desktoppet.pomodoro/index.js)：番茄钟，示范定时器与 `mount` 清理、完成时发系统通知。
- [`plugins/com.desktoppet.notes/index.js`](../plugins/com.desktoppet.notes/index.js)：随手记，示范实例存储与输入防抖。
- [`plugins/com.desktoppet.notes-vue/index.js`](../plugins/com.desktoppet.notes-vue/index.js)：随手记（Vue 重写版），示范 `card.services.storage` 实例存储与防抖落盘。
- [`plugins/com.desktoppet.weather/index.js`](../plugins/com.desktoppet.weather/index.js)：天气，示范联网请求、把上次快照存进实例存储、请求失败时降级显示快照。
- [`plugins/com.desktoppet.chat/index.js`](../plugins/com.desktoppet.chat/index.js)：聊天，示范在独立卡片窗口里调用 `services.llm` 做流式对话。

### 1.2 装进去

1. 打开设置 → 插件 → `从目录安装…`，选中插件文件夹（不是压缩包，本版本只接受目录）。
2. 回到面板，点标题栏的 `＋`（还没有卡片时点"添加卡片"），在抽屉里选中你的组件和档位。
3. 卡片出现在网格里。

安装时宿主会先把目录复制到暂存位置、按扫描规则校验一遍，通过才替换正式目录。所以**装一个坏插件不会顶掉已经能用的旧版本**。复制时会跳过 `node_modules` 与 `.git`。

覆盖安装：同 id 再装一次就是更新，旧目录被替换，**实例数据保留**。改完代码重装一次、回面板，卡片重新挂载，跑的就是新代码。

### 1.3 插件放在哪

从设置页安装时你不用关心路径。手动复制的话：

| 平台 | 路径 |
|---|---|
| macOS | `~/Library/Application Support/com.qingyi.desktoppet/plugins/` |
| Windows | `%APPDATA%\com.qingyi.desktoppet\plugins\` |
| Linux | `~/.local/share/com.qingyi.desktoppet/plugins/` |

目录名是应用 identifier（`com.qingyi.desktoppet`），不是产品名。手动放进去的插件不会自动出现，重开设置页或重启应用才会重新扫描。

macOS 上可以直接建目录：

```bash
mkdir -p ~/Library/Application\ Support/com.qingyi.desktoppet/plugins/com.you.hello
```

---

## 2. 目录与清单

### 2.1 目录结构

```
com.you.hello/
  manifest.json
  index.js
  icon.png        ← 可选，走 card.asset('icon.png') 用
```

- 目录名必须等于清单里的 `id`，只允许字母、数字、`.`、`_`、`-`，且不能以点开头。宿主按目录名认插件。
- 入口是单文件，`main` 缺省 `index.js`；源码上限 8 MB。

### 2.2 manifest.json

```json
{
  "id": "com.you.hello",
  "name": "Hello",
  "version": "0.1.0",
  "engines": { "pet": "^1.0.0" },
  "main": "index.js",
  "contributes": {
    "cards": [
      {
        "id": "hello",
        "title": "打个招呼",
        "defaultSize": "medium",
        "sizes": [
          { "id": "small", "w": 1, "h": 1, "label": "小" },
          { "id": "medium", "w": 2, "h": 2, "label": "中" }
        ]
      }
    ]
  }
}
```

宿主真正读取的字段只有这些：

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 反向域名式，必须等于目录名；同时是存储与文件目录的命名空间 |
| `name` | 是 | 显示名，出现在添加抽屉、设置页、卸载确认里 |
| `version` | 否 | 插件自己的版本，会原样传给 `ctx.version`，缺省 `'0.0.0'` |
| `main` | 否 | 插件目录内的相对路径，缺省 `index.js`；绝对路径与 `..` 会被拒绝 |
| `engines.pet` | 否 | 兼容的宿主版本范围。**目前只是元信息，不做校验** |
| `contributes.cards[]` | 是 | 至少一张可用卡片；缺整段 `contributes` 或某张卡 `sizes` 为空，安装/扫描直接失败 |

其它字段（`author`、`description`、`icon` 之类）不会报错，但也不会显示——宿主不读它们。

### 2.3 卡片声明

```json
{
  "id": "pomodoro",
  "title": "番茄钟",
  "defaultSize": "medium",
  "sizes": [
    { "id": "small", "w": 2, "h": 2, "label": "小" },
    { "id": "medium", "w": 3, "h": 4, "label": "中" },
    { "id": "large", "w": 4, "h": 5, "label": "大" }
  ],
  "window": { "defaultWidth": 480, "defaultHeight": 360, "minWidth": 360, "minHeight": 240 }
}
```

- `id` 对应 `registerCard(id, module)` 的 `id`，不是实例 id。同一个类型可以被添加多次。
- `w`/`h` 是网格单位：`w` 会被夹到 1–8，`h` 至少 1。
- `sizes` 里每档的 `id` 不能为空；某张卡 `sizes: []` 会让**整个插件安装/扫描失败**（宿主校验报"卡片没有声明 sizes"），不是只丢这一张。卡片 `id` 为空、或所有档位 `id` 都为空的卡片会被前端丢弃。
- `defaultSize` 必须是某个档位的 `id`，写错或漏写时取第一档。
- `label` 只是给人读的描述，**界面上不显示**；添加抽屉里每档一律标 `w×h`。
- `title` 只出现在添加抽屉与设置页的插件列表里，卡片本身没有标题栏。
- `window` 是独立窗口的尺寸声明，四个字段都可选，缺的用宿主缺省（640×480，最小 480×360）补。**只有写了 `window`（至少一个字段）的卡片才能开窗**：没写（或写 `window: {}`）时 `requestExpand` 返回 `not-supported`。

**档位 id 发布后不要改、不要删**：用户的布局存的是档位 id。删掉某一档，用这一档的卡片会回落成 `defaultSize`，用户会看到一个自己没选过的尺寸。

仓库内的 com.desktoppet.stopwatch 插件提供倒计时与秒表两张 2×2 卡片。

### 2.4 命令声明

```json
{ "contributes": { "commands": [{ "id": "pomodoro.start", "title": "开始专注" }] } }
```

清单里的命令**读不到前端**（宿主只解析 `contributes.cards`），所以别指望靠它生成菜单，界面上也没有命令入口。真能跑的只有 `activate` 里 `registerCommand` 注册的那份：

```js
ctx.registerCommand('pomodoro.start', () => { /* … */ })
```

调用时 id 要写全：`services.commands.run('com.you.pomodoro:pomodoro.start')`。

**命令要配一张可用卡片。** 只有命令声明、没有卡片的插件会被整个跳过（`activate` 根本不运行），命令自然也注册不上；而且注册表是每个窗口一份，独立卡片窗口里要再注册一遍。

---

## 3. 入口与生命周期

```js
export function activate(ctx) {
  ctx.log.info('激活')

  // 注册命令、插件级订阅放这里
  ctx.registerCommand('hello', () => ctx.services.pet.say('你好呀'))

  ctx.registerCard('hello', {
    // el 是一张已经在 Shadow DOM 里的空 div
    mount(el, card) {
      const label = document.createElement('span')
      label.textContent = '你好'
      el.append(label)

      // 返回清理函数：实例销毁时调用一次
      return () => label.remove()
    },
  })
}
```

调用次数：

```
activate(ctx)              每个插件一次
ctx.registerCard(...)      每个组件类型一次
mount(el, card)            每个实例一次
```

- `activate` 每个 webview 只跑一次，不是全插件一次：面板窗口跑一次，每个独立卡片窗口各自再跑一次。跨窗口要共享的状态放 `sharedStorage`，别放在 `activate` 闭包里。
- 实例状态（计时器、输入内容、滚动位置）必须放在 `mount` 里。放进 `activate` 闭包就是同一窗口内所有实例共享。
- `mount` 的返回值可以是 `undefined`，也可以是清理函数；`card.onDispose(fn)` 等价，但返回值更不容易漏。
- 删光所有实例**不会**卸载插件，激活成果一直留到关掉这个窗口或重新加载。所以别在 `activate` 里挂一个没人清理的定时器。
- `activate` 抛错时，该插件的卡片显示失败原因与"重试"按钮；重试会丢掉激活缓存、重新跑一遍 `activate`。

`activate` 的返回值如果是函数，以及 `ctx.onDispose(fn)` 注册的回调，当前**不会被调用**——宿主还没有"卸载插件"这个时机。清理逻辑老实写在 `mount` 的返回值里。

---

## 4. 尺寸与档位

`mount` 收到的 `card.size`：

```js
{
  sizeId: 'small',    // 当前档位 id
  width: 190,         // 内容区 CSS 像素，实测值
  height: 190,
  cols: 2,            // 占几列
  rows: 2             // 占几行
}
```

- **档位在添加时选定，之后没有改档入口。** 用户想换尺寸只能删掉这张、按另一档重新添加——那是一个新的 `instanceId`，实例存储里的东西不会跟过来。
- 版式**按 `sizeId` 分支**，不要按像素断点。面板宽度变化时 `width` / `height` 会变，`sizeId` / `cols` / `rows` 不变。
- 档位内部再要微调，用 CSS 容器查询（`@container`），不要监听窗口宽度。

网格固定 8 列，行高等于列宽，所以单元格永远是正方形：

```
列宽 colW   = (网格可用宽度 − 间距 × (8 + 1)) ÷ 8
卡片外廓宽  = colW × cols + 间距 × (cols − 1)
卡片内容区  = 外廓 − 20px        // 宿主的内边距 10px × 2
```

间距是 8px。默认 900 宽的窗口下 `colW` 约 100px，`2×2` 的内容区约 190×190；面板变宽变窄，这些像素值都跟着变。**所以只写百分比和 `sizeId` 分支，别把像素写死。**

`card.onResize(cb)` 在实测尺寸变化时触发（比如用户拉宽面板），回调收到新的 `CardSize`；`mount` 时存下 `card.size` 的引用也能读到最新值，因为宿主是原地更新同一个对象。多数卡片不需要它。

---

## 5. 主题

卡片背景、圆角、内边距、hover 反馈都是宿主画好的。你只管往里填内容，并且：

- 颜色一律用 CSS 变量，别写死色值：

```css
.root {
  width: 100%;
  height: 100%;
  padding: 0;                            /* 宿主已经给了 10px */
  color: var(--md-sys-color-on-surface);
  border-radius: var(--dp-shape-radius-md);
}
.hint { color: var(--md-sys-color-on-surface-variant); }
.block { background: var(--md-sys-color-surface-container-high); }
```

- 不要给根节点设 `background`、`border`、`box-shadow`：宿主用它们表达 hover / 拖动 / 加载态，盖上去会打架。
- 不要画 `1px` 分隔线、不要用渐变；要分区就铺一块 `surface-container-high` 的实底。
- 圆角只用 `--dp-shape-radius-sm` / `md` / `lg`。
- 字号只用宿主的四档 token，**不要写死 px**：

```css
.title { font-size: var(--dp-font-md); font-weight: 600; }  /* 块标题 */
.body  { font-size: var(--dp-font-sm); }                    /* 正文（默认） */
.hint  { font-size: var(--dp-font-xs); opacity: 0.55; }     /* 辅助文字 */
```

  层级从大到小是 `md(13px) > sm(12px) > xs(11px)`；同一层级内要强调就用 `font-weight: 600`，**不要加大字号**——插件的标题不允许比宿主的分组标题更大。
- canvas 场景用 `card.theme.getColor('primary')` 取实际色值（它读的是 M3 的 primary 角色），并订阅 `card.theme.onChange(cb)` 重绘。

完整的 48 个 token 清单（含字号）见 [`docs/plugin-api.md#theme`](plugin-api.md#theme)。

### 使用宿主 UI Kit

按钮、开关、输入框这些控件**直接写 `md-*` 标签**，宿主已经注册好（清单见 [`plugin-api.md#ui-kit`](plugin-api.md#ui-kit)）：

```html
<md-switch aria-label="置顶"></md-switch>
<md-outlined-text-field aria-label="备注" value=""></md-outlined-text-field>
<md-filled-button>保存</md-filled-button>
```

- **不要打包或 import MWC**：宿主只注册一份，插件再 `import '@material/web/...'` 会因重复 define 直接报错。
- MWC 组件是 shadow DOM，`<label>` 包不住；`md-switch` / `md-radio` / 输入类必须给 `aria-label`。
- 自己用 Vite 构建插件时，把 `md-*` 声明成自定义元素，避免 Vue 把它们当组件解析：

```js
// vite.config.js
export default {
  plugins: [vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('md-') } } })],
}
```

---

## 6. 数据

三种存储，别用错：

| 你要存的东西 | 用哪个 |
|---|---|
| 这张卡片自己的状态（草稿、计时进度） | `card.services.storage` |
| 同一插件所有卡片共享的配置、累计统计 | `card.services.sharedStorage` |
| 图片、音视频、导出文件 | `card.services.files` |

`storage` 的作用域已经绑在当前实例上，你不需要也不能传 `instanceId`。`sharedStorage` 所有实例共用一份，会串，自己加 key 前缀。

```js
// 实例级：读回上次的内容
const saved = await card.services.storage.get('draft')

// 写：值必须可 JSON 序列化；传 undefined 等价于删除
await card.services.storage.set('draft', input.value)
```

几个容易踩的点：

- 没有这个 key 时 `get` 返回 `undefined`；**存过 `null` 读回来也是 `undefined`**，别拿 `null` 当哨兵。
- 配额：单值 256 KB，同一插件的所有实例 + 共享合计 1 MB，超了报 `QUOTA_EXCEEDED`。
- 二进制不要进 storage。用 `files.save(blob, { ext })` 或 `files.pick()`，单文件 50 MB、每个实例 200 MB；`files.usage()` 汇总整个插件，多实例时 `bytes` 可能超过 `limitBytes`。
- 文件名由宿主生成。把返回的 `name` 原样存起来，显示图片时用 `files.url(name)`（同步，拿不到时是空串），别自己拼路径。
- **卸载插件会删掉它的全部数据**；覆盖安装（同 id 重装）保留数据。

详细语义见 [`docs/plugin-api.md#storage`](plugin-api.md#storage) 与 [`docs/plugin-api.md#files`](plugin-api.md#files)。

---

## 7. 事件、宠物、通知、命令与模型

这几样能力都在 `services` 上，插件级和卡片级都能用。

**窗口内事件**：同一插件的所有卡片共用一条总线，卡片之间可以互相通知；不跨窗口（面板与独立卡片窗口是两个 webview）。

```js
const off = card.services.events.on('tick', (payload) => {
  card.log.debug('收到', payload)
})
card.services.events.emit('tick', { left: 30 })
off()   // 取消订阅；不取消的话在 mount 返回的清理函数里调
```

**驱动宠物**：返回的是"事件已发出"，不是"用户看到了"。

```js
await card.services.pet.play('happy')          // 状态名由宠物窗口的状态机判定，传错只被丢弃
await card.services.pet.say('休息一下', 3000)   // 第二个参数是毫秒，缺省 4000
```

**系统通知**：返回 `false` 表示没送达（无权限、平台不支持），不抛异常；标题与正文都为空时直接 `false`。标题超过 120 字符、正文超过 500 字符会被宿主拒绝，Promise 以 `QUOTA_EXCEEDED` 拒绝；IPC 失败也会 reject。把用户输入塞进正文前先截断。

```js
const ok = await card.services.notify({ title: '番茄钟', body: '25 分钟专注完成' })
if (!ok) card.log.warn('通知没送达')
```

**命令**：`run` 的 id 必须写全 `pluginId:commandId`，未注册会抛错；`list()` 能看到当前窗口里注册过的命令。

```js
// activate 里注册
ctx.registerCommand('start', () => { /* … */ })

// 卡片里调（activate 里用 ctx.services.commands 也一样）
await card.services.commands.run('com.you.pomodoro:start')
```

命令没有界面入口，所以要么插件自己调，要么放在卡片按钮里。

**调用模型**：用户先在「设置 → 模型」里维护模型列表并指定「使用中」那条。插件只拿到服务对象，**拿不到地址与 Key**；`listModels()` 给出可选模型与能力，`modelId` 不传就用使用中的那条。`chat()` 是流式，退出 `for await` 会中断请求。

```js
const models = await card.services.llm.listModels()
const model = models.find((m) => m.active) ?? models[0]
try {
  for await (const piece of card.services.llm.chat({
    messages,
    modelId: model?.id,
    thinking: model?.capabilities.thinking.includes('medium') ? 'medium' : undefined,
    contextMessages: 10, // 保留最近 10 条历史；0 = 只发最后一条
  })) {
    el.textContent += piece
  }
} catch (err) {
  el.textContent = err.code === 'config' ? '请先在设置里配置模型' : `出错了：${err.message}`
}
```

`messages` 是 `{ role: 'system' | 'user' | 'assistant', content }` 的数组，**历史由你自己拼**（宿主不存会话）。`thinking` 只对 OpenAI 兼容接口生效（`off` 不发；服务端不认 `reasoning_effort` 时宿主会自动去掉它重试一次）；`contextMessages` 只对支持上下文的模型生效。诗酱这类整包接口会把用不上的参数**丢掉**而不是报错——但也更严：只发最后一条 `user`、只带第一张 `data:` 图片、整段一次返回。只需要整段结果时用 `await card.services.llm.complete(req)`。失败一律带 `code`：`config`、`auth`、`rate-limit`、`network`、`aborted`、`server`，按它分支即可。

这会花用户的钱：别在渲染循环里调，也别在 `mount` 里无条件发请求。

完整例子见 [`plugins/com.desktoppet.chat/index.js`](../plugins/com.desktoppet.chat/index.js)：它把多个会话的正文分别存在实例存储里、图片存在插件文件目录（`services.files`），用 `requestExpand()` 把聊天搬到独立窗口。

---

## 8. 调试

没有 dev server 入口：`main` 必须是插件目录内的相对路径，`http://` 与绝对路径都会被拒绝。日常循环只有三步：

1. 改插件目录里的源码。
2. 设置 → 插件 → `从目录安装…`，再选同一个文件夹（同 id 即覆盖更新）。
3. 回面板。卡片会重新挂载，跑的是新代码。

日志用 `ctx.log.debug / info / warn / error`，写到面板窗口的开发者工具控制台，带 `[pluginId]` 或 `[pluginId:cardId]` 前缀。**日志不落盘**，用户也看不到——需要用户知道的事，用 `notify` 或者画在卡片上。

看不到控制台时，先看卡片显示的是"插件加载失败（原因）"还是空白：前者是 `activate` 抛错或入口没导出 `activate`，卡片上有"重试"；后者多半是 `mount` 没往 `el` 里塞东西。

---

## 9. 打包

用 Vite 库模式输出单个 ESM：

```js
// vite.config.js
import vue from '@vitejs/plugin-vue'

export default {
  plugins: [vue()],
  build: {
    lib: { entry: 'src/index.js', formats: ['es'], fileName: () => 'index.js' },
    cssCodeSplit: false,
    rollupOptions: {
      output: { inlineDynamicImports: true },
    },
  },
}
```

- **产物必须单文件**：宿主用 `import()` 加载一个 blob，出现 sibling chunk 就是 404。动态 import 要 `inlineDynamicImports` 打平。
- **框架必须打进产物**：没有 importmap，`import 'vue'` 在 blob 模块里直接失败，所以不要写 `external: ['vue']`。代价是体积（Vue 运行时约 100 KB）。
- **CSS 内联**：宿主不会加载单独的 `.css`。用 `cssCodeSplit: false` 配一个把样式注入 DOM 的小插件，或者在 `mount` 里自己创建 `<style>`（`el` 在 Shadow DOM 内，插进去只作用于这张卡片）。
- 单文件源码上限 8 MB。
- 打包完把 `index.js`、`manifest.json` 和资源文件一起放进插件目录（或直接拿这个目录去安装）。

---

## 10. 权限与信任

**没有沙箱。** 插件和宿主跑在同一个 webview 里：能访问任意 DOM、能发网络请求、能调用宿主暴露的 Tauri 命令。也就是说，一个插件能干的事，和宿主自己能干的事一样多。

安装界面已经明确提示"插件可访问你的文件与网络，请只安装来源可靠的插件"。写插件时：

- 不要做用户没预期的事。联网、读文件、发通知，都写进卡片界面或说明里。
- 不要读不属于你的数据：`files` 只能碰自己的目录，`storage` 只能碰自己的命名空间。
- 不要试图绕过宿主的交互约束（比如编辑态下的 `pointer-events: none`），那不是安全边界，只是界面约定。

---

## 11. 已知限制与常见问题

| 限制 | 说明 |
|---|---|
| 只能是前端 JS | 做不到原生能力；要用 Rust 得改宿主 |
| 单文件产物 | 不支持多 chunk、动态 import 分包 |
| 资源必须走 `card.asset()` | 相对路径在 blob 模块里没有 base URL，`new Image().src = './a.png'` 拿不到文件 |
| 不能用宿主组件库 | 视觉统一靠 CSS 变量，不靠共享组件 |
| storage 存不了二进制 | 图片/音视频走 `files`，单文件 50 MB、每实例 200 MB |
| 只能访问自己的文件目录 | 读不到磁盘任意路径；`pick()` 是唯一入口，拿到的还是副本 |
| 不能存密钥 | 插件拿不到系统钥匙串，敏感值让用户自己填 |
| 命令没有界面入口 | 只能由插件或卡片按钮通过 `commands.run` 触发 |
| 插件不会卸载 | 删光卡片也不释放，`activate` 的成果留到关面板或重载 |
| 独立窗口有上限 | 同时打开的卡片窗口到达上限时 `requestExpand` 返回 `too-many-windows` |

**卡片一片空白？**
先看控制台。常见原因：`mount` 没往 `el` 里塞东西、根节点没设 `height: 100%`。

**样式不生效？**
你在 Shadow DOM 里，外部样式表管不到。样式要插进 `el` 内部（`el.append(styleEl)`）。

**图片加载失败？**
插件目录里的资源用 `card.asset('icon.png')`；用户选的文件用 `files.url(name)`。相对路径在 blob 模块里必然失败。

**两个实例互相干扰？**
实例状态写进 `activate` 闭包了，或者挂在 `CardModule` 上（`this.timer`）。挪到 `mount` 的局部变量里。

**主题变了颜色没变？**
用了硬编码颜色。换成 `var(--md-sys-color-*)`；canvas 场景用 `card.theme.getColor()` 并订阅 `onChange`。

**在 `activate` 里存不了数据？**
`ctx.services` 上没有 `storage`——它必须绑实例，只在 `CardContext` 上有。插件级持久化用 `sharedStorage`。

**用户想要另一个尺寸，我怎么保住他的数据？**
尺寸在添加时定型，用户只能删掉重加，那是一个新 `instanceId`，旧实例数据不会自动跟过来。所以舍不得丢的东西（草稿、清单）别只留在内存里；要跨实例共享就用 `sharedStorage`。

**删光卡片后我的定时器还在跑？**
正常，插件不会被卸载。把清理写进 `mount` 返回的函数里，别写在 `activate` 的 `onDispose` 里（当前不会执行）。

**改了代码没生效？**
重装一次同目录（设置 → 插件 → 从目录安装），再回面板；卡片重新挂载时才跑新代码。
