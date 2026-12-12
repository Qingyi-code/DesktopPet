# 插件开发文档重写 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `docs/plugin-guide.md` 重写成与代码一致的插件开发文档，并拆出一份逐成员对齐 `src/lib/plugin-api.ts` 的 API 参考。

**Architecture:** 两份文档分工：`docs/plugin-guide.md` 是"照着做就能装上一个插件"的教程，`docs/plugin-api.md` 是"每个成员到底是什么语义"的参考手册。两者都以代码为唯一事实来源（`src/lib/plugin-api.ts`、`src-tauri/src/plugins.rs`、`plugins/` 三个示例），并用一个文档契约测试防止再次漂移。

**Tech Stack:** Markdown、Vitest（文档契约测试用 `import.meta.glob` 读原文，不引入 fs）。

**Spec:** 没有独立设计文档。权威来源是代码：`src/lib/plugin-api.ts`（契约）、`src-tauri/src/plugins.rs`（清单校验）、`src-tauri/src/plugin_admin.rs`（安装）、`plugins/*/`（可运行示例）。

## Global Constraints

- 只写代码里存在的 API。`services` 目前只有 `events`、`pet`、`notify`、`commands`，卡片另有 `storage`、`sharedStorage`、`files`；**没有 audio、没有 llm**。
- 安装路径按 identifier：macOS `~/Library/Application Support/com.qingyi.desktoppet/plugins/`。
- 插件入口是单文件原生 ESM：不能有顶层 `import`，框架必须打进产物，没有 importmap。
- 命令没有界面入口：只能由插件自己调 `services.commands.run('pluginId:commandId')`；清单里的 `contributes.commands` 读不到前端。
- `engines.pet` 目前不校验；`main` 缺省 `index.js`。
- 文档语言为中文，代码示例用 `js`，与 `plugins/` 里的实现风格一致（原生 DOM、无框架）。
- 三个示例插件的 id 必须能被文档读者找到：`com.desktoppet.pomodoro`、`com.desktoppet.notes`、`com.desktoppet.weather`。

## Review Focus

- 文档提到不存在的服务：`ctx.services.audio` / `ctx.services.llm` 是旧版指南里真实存在的整章内容，读者会照着写 → 成员存在性测试（Task 1）。注意 `plugin-api.ts` 的注释里**提到**这两个词（作为"将来"），所以判定必须剥掉注释。
- 安装路径又写回产品名 `DesktopPet/plugins` → 正向路径断言 + 禁用词（Task 1）。
- 文档里的插件 id 拼错，或三个示例没被提到 → 插件 id 测试（Task 1）。
- 文档里引用的仓库内文件路径在重构后失效，或引用的是目录（`` `plugins/` ``）→ 路径存在性测试（Task 1，目录按前缀匹配）。
- API 参考写反语义（`storage.get` 缺 key 返回 `undefined` 而不是 `null`、`notify` 返回 `false` 而不是抛错、`files.url()` 同步且可能空串）→ Task 2 成员表逐条写明降级行为，Task 5 人读复查。

---

### Task 1: 文档契约测试（先红）

**Files:**
- Create: `src/services/plugin-docs.test.ts`

**Interfaces:**
- Consumes: `src/lib/plugin-api.ts` 的原文、`plugins/*/manifest.json`、`docs/*.md` 原文、仓库内文件清单。
- Produces: 无导出；这组测试是后续三个任务的验收口径。

- [ ] **Step 1: 写测试**

```ts
import { describe, expect, it } from 'vitest'
import type { PluginManifest } from './plugin-registry'

/** 只读顶层 docs/*.md：docs/superpowers 下的计划与设计稿不该受这条规则约束 */
const docs = import.meta.glob('../../docs/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

/** 只要 key，不执行模块：src/main.ts 之类被 eager 导入会真的跑起来 */
const repoFiles = import.meta.glob('../../{src,plugins,docs,examples}/**/*')

/** 相对说明符会被 Vite 规范化（`../../src/lib/x` → `../lib/x`），统一成绝对 URL 再比 */
function hrefOf(relativePath: string): string {
  return new URL(relativePath, import.meta.url).href
}

const repoHrefs = new Set(Object.keys(repoFiles).map(hrefOf))

const manifests = import.meta.glob('../../plugins/*/manifest.json', {
  eager: true,
  import: 'default',
}) as Record<string, PluginManifest>

const apiSource = import.meta.glob('../lib/plugin-api.ts', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

const allDocs = Object.values(docs).join('\n')
const pluginIds = new Set(Object.values(manifests).map((m) => m.id))

/** 注释里写的"将来会有 audio/llm"不算存在，只看声明 */
const apiCode = Object.values(apiSource)[0]
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/.*$/gm, '')

const FORBIDDEN = ['@dp/plugin-api', 'defineVueCard', 'Application Support/DesktopPet']

describe('插件文档必须与代码一致', () => {
  it('ctx 与 services 只提真实存在的成员', () => {
    const missing: string[] = []
    for (const [path, text] of Object.entries(docs)) {
      // 前瞻匹配：`ctx.services.audio` 要同时验 `services` 和 `audio`，普通全局匹配会跳过后者
      for (const m of text.matchAll(/(?=\b(?:ctx|services)\.([A-Za-z_][A-Za-z0-9_]*))/g)) {
        if (!new RegExp(`\\b${m[1]}\\b`).test(apiCode)) missing.push(`${path}: ${m[1]}`)
      }
    }
    expect([...new Set(missing)]).toEqual([])
  })

  it('安装路径按 identifier 写，没有过时说法', () => {
    expect(allDocs).toContain('Application Support/com.qingyi.desktoppet/plugins')
    for (const word of FORBIDDEN) expect(allDocs).not.toContain(word)
  })

  it('提到的 com.desktoppet.* 插件都真的存在，且三个示例都被提到', () => {
    for (const m of allDocs.matchAll(/com\.desktoppet\.[a-z]+/g)) {
      expect(pluginIds.has(m[0]), `文档提到不存在的插件 ${m[0]}`).toBe(true)
    }
    for (const id of pluginIds) expect(allDocs).toContain(id)
  })

  it('引用的仓库内文件路径都存在', () => {
    const missing: string[] = []
    for (const [path, text] of Object.entries(docs)) {
      for (const m of text.matchAll(/`((?:src|plugins|docs|examples)\/[A-Za-z0-9_./-]+)`/g)) {
        const href = hrefOf(`../../${m[1]}`)
        const exists = m[1].endsWith('/')
          ? [...repoHrefs].some((file) => file.startsWith(href))
          : repoHrefs.has(href)
        if (!exists) missing.push(`${path}: ${m[1]}`)
      }
    }
    expect(missing).toEqual([])
  })
})
```

- [ ] **Step 2: 运行，确认红**

Run: `pnpm exec vitest run src/services/plugin-docs.test.ts`
Expected: 只有第一个用例失败，`missing` 里是 `../../docs/plugin-guide.md: audio` 与 `../../docs/plugin-guide.md: llm`（各出现多次，去重后两条）；其余三个用例此时就应通过——它们守的是"别人以后再改坏"，不是当前的红。若其余用例也红，先别改测试判定口径，把对应用例的报错记下来，在 Task 3 重写时一并修掉文档里的对应句子。

- [ ] **Step 3: 提交测试**

```bash
git add src/services/plugin-docs.test.ts
git commit -m "test: pin plugin docs to the real plugin contract"
```

---

### Task 2: 写 `docs/plugin-api.md`

**Files:**
- Create: `docs/plugin-api.md`
- Modify: `src/lib/plugin-api.ts:5-7`（顶部注释）

**Interfaces:**
- Consumes: `src/lib/plugin-api.ts`（逐成员抄签名与语义，不抄注释里的未来计划）、`src/styles/tokens.css`（token 清单）、`src-tauri/src/plugin_files.rs`（50MB/200MB）、`src-tauri/src/plugin_store.rs`（256KB/1MB 配额）。
- Produces: 稳定的小节标题，供 `docs/plugin-guide.md` 与 README 链接：`#plugincontext`、`#cardcontext`、`#storage`、`#files`、`#events`、`#pet`、`#notify`、`#commands`、`#theme`、`#日志`。

- [ ] **Step 1: 按这七节写正文**

1. 生命周期与调用次数：`activate()` 全插件一次、`registerCard()` 每类型一次、`mount()` 每实例一次；`PluginContext` 与 `CardContext` 的区别（前者没有 `storage`，因为它必须绑实例）。
2. `PluginContext` 成员表：`pluginId`、`version`、`registerCard(id, module)`、`registerCommand(id, run)`、`services.sharedStorage`、`log`、`onDispose(fn)`。
3. `CardContext` 成员表：`pluginId`、`cardId`、`instanceId`、`instanceIndex`、`size`、`onResize(cb)`、`theme`、`services`（含 `storage`/`sharedStorage`/`files`）、`asset(path)`、`log`、`requestExpand(opts)`、`isExpanded`、`onExpandChanged(cb)`、`onDispose(fn)`。每个成员写：签名、语义、失败/降级行为。
4. `Storage`：`get/set/remove/keys/clear` 的返回语义（缺 key 返回 `undefined`，存 `null` 读回也是 `undefined`）、单值 256KB / 合计 1MB、值必须可 JSON 序列化。
5. `FileService`：`pick/save/url/list/remove/usage`；文件名由宿主生成、单文件 50MB、每插件 200MB、`url()` 同步且拿不到时是空串。
6. 其余服务：`EventBus`、`PetService`（`play(state)`、`say(text, ms?)`，返回"已发出"）、`Notifier`（返回 `false` 表示没送达）、`CommandService`（`run(id)` 必须写 `pluginId:commandId`、`list()`）。
7. `ThemeAccess` 与 token：`getColor(token)`、`scheme()`、`onChange(cb)`；token 清单以 `src/styles/tokens.css` 为准，逐个列出实际存在的 16 个名字（13 个 `--dp-color-*` + 3 个 `--dp-shape-radius-*`），不写"等等"。

- [ ] **Step 2: 自查没有编造**

Run: `grep -n "audio\|llm\|instanceId 参数" docs/plugin-api.md`
Expected: 无输出（提到 `storage` 不接收 `instanceId` 的说明可以，但不能有 audio/llm）

- [ ] **Step 3: 修掉 `plugin-api.ts` 顶部与代码矛盾的注释**

`src/lib/plugin-api.ts:5-7` 现在写着"`services` 目前只有存储（storage / sharedStorage）：其余服务（llm、files、audio…）等服务层落地再一个字段一个字段地加"。改成与契约一致的一句：

```ts
 * `services` 在插件级有 `events` / `pet` / `notify` / `commands` / `sharedStorage`，
 * 卡片级另加 `storage` / `files`。没有 audio、llm——不加占位字段，占位会让人以为能用。
```

- [ ] **Step 4: 提交**

```bash
git add docs/plugin-api.md src/lib/plugin-api.ts
git commit -m "docs: add plugin API reference"
```

---

### Task 3: 重写 `docs/plugin-guide.md`

**Files:**
- Modify: `docs/plugin-guide.md`（整体替换，保留仍然正确的行内细节）
- Delete: 无（同一路径重写）

**Interfaces:**
- Consumes: `docs/plugin-api.md` 的小节锚点；`plugins/com.desktoppet.{pomodoro,notes,weather}` 的真实代码与清单。
- Produces: 教程正文，章节固定为下面的 11 节。

- [ ] **Step 1: 按这十一节重写**

1. 三分钟上手：设置 → 插件 → 从目录安装 → 回面板添加；覆盖安装循环（改代码、重装同目录、回面板）。
2. 目录与清单：`plugins/<id>/{manifest.json,index.js}`；字段表（`id` 必须等于目录名、`name`、`version`、`main` 缺省 `index.js`、`contributes.cards[]` 的 `id/title/defaultSize/sizes[].{id,w,h,label}/window`）；明确 `contributes.commands` 读不到前端、`engines.pet` 不校验。
3. 入口与生命周期：`export function activate(ctx)`；`registerCard`；`mount(el, ctx)` 返回清理函数；清理写在返回函数里而不是 `activate` 的 `onDispose`。
4. 尺寸与档位：`size.sizeId` / `size.cols` / `size.rows`；按档位切版式，不按像素；面板宽度变化时 `colW` 会变。
5. 主题：直接用 `--dp-color-*` CSS 变量；点链接到 `docs/plugin-api.md#theme`。
6. 数据：实例 `storage`、插件级 `sharedStorage`、二进制走 `files`；跨档位重加卡片会换 `instanceId`。
7. 事件、宠物、通知、命令：各给一段最小代码，签名与 `docs/plugin-api.md` 一致。
8. 调试：没有 dev server 入口；`ctx.log.*` 只在控制台与日志文件；改完重装再看。
9. 打包：单文件、`inlineDynamicImports`、CSS 内联、框架打进产物（不要 `external: ['vue']`）。
10. 权限与信任：没有沙箱，插件能访问 DOM、网络与宿主允许的 Tauri 命令；安装时界面已提示。
11. 已知限制与 FAQ：命令无界面入口、单文件、资源走 `asset()`、storage 不能存二进制、卸载会删数据、重装保留数据。

- [ ] **Step 2: 三处示例必须指向真实代码**

每个插件至少提到一次，并说明它示范了什么（番茄钟=生命周期的定时器清理，随手记=实例存储与防抖，天气=网络与快照降级），链接写 `plugins/<id>/index.js`。

- [ ] **Step 3: 跑契约测试**

Run: `pnpm exec vitest run src/services/plugin-docs.test.ts`
Expected: PASS（如果还红，按报错改对应句子，不要改测试的判定口径）

- [ ] **Step 4: 提交**

```bash
git add docs/plugin-guide.md
git commit -m "docs: rewrite plugin guide against the real API"
```

---

### Task 4: 交叉链接与入口

**Files:**
- Modify: `README.md`（文档链接）
- Modify: `docs/install.md`（如有"装插件"相关句子，指向 guide）

- [ ] **Step 1: README 指向两份文档**

`README.md:50` 现在只有一句"写插件看 [docs/plugin-guide.md](docs/plugin-guide.md)"。改成同时给出两份：教程 `docs/plugin-guide.md`、逐成员 API 参考 `docs/plugin-api.md`。

- [ ] **Step 2: 检查 install.md 有没有教错的安装方式**

Run: `grep -n "插件\|plugin" docs/install.md`
Expected: 当前该文件只讲应用安装与 macOS 打开方式，没有插件指令 → 跳过修改；若改写后出现插件内容，必须指向 guide 而不是自己写一套路径。

- [ ] **Step 3: 提交**

```bash
git add README.md docs/install.md
git commit -m "docs: link plugin guide and API reference from README"
```

---

### Task 5: 全量验证

**Files:** 无

- [ ] **Step 1: 文档契约测试**

Run: `pnpm exec vitest run src/services/plugin-docs.test.ts`
Expected: PASS

- [ ] **Step 2: 全套测试与类型检查**

Run: `pnpm test && pnpm exec vue-tsc --noEmit`
Expected: 全绿

- [ ] **Step 3: 人读一遍**

只检查测试查不出来的东西：示例代码是否自洽（变量先定义后用）、章节顺序是否能让新人从零走到装上、有没有"将来会支持"的承诺（有就删掉或改成"不支持"）。
