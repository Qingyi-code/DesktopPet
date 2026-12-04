# 磁盘插件三件套与可验证安装 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让面板能真正安装、覆盖更新、卸载三个随仓库分发的插件（番茄钟、随手记、天气），并删掉全部内置占位卡片。

**Architecture:** 插件是 `plugins/<id>/` 下"清单 + 自包含 ESM 入口"的文件夹，Rust 扫描并整目录复制到应用数据目录，前端用 blob `import()` 加载。安装改为 staging 目录校验通过后再替换，保证坏版本不会顶掉可用版本；卸载同时驱逐内存缓存，避免重装读到旧数据。

**Tech Stack:** Tauri 2（Rust）、Vue 3 + TypeScript、Vitest、grid-layout-plus、Open-Meteo 公开接口。

**Spec:** `docs/superpowers/specs/2026-12-04-disk-plugins-design.md`

## Global Constraints

- 插件入口只读 `main` 指向的一个文件（缺省 `index.js`），必须是目录内相对路径，≤ 8MB。
- 插件入口必须是原生 ESM：顶层不得有 `import` 语句、不得触碰 `document`/`window`，只能用宿主 ctx。
- 清单 `id` 必须等于插件目录名，且匹配 `^[A-Za-z0-9][A-Za-z0-9._-]*$`（不合法则拒绝安装/扫描）。
- 卡片存储键是 `pluginId:cardId`；插件 id 一变，旧布局条目降级为"卡片不可用"。
- 实例存储 `services.storage` 按 `instanceId` 隔离，卸载会删除该插件全部实例数据。
- 插件不声明 `contributes.commands`（Rust 侧会丢字段，见 spec §6.1）。
- `csp: null`，天气插件直接 `fetch`，不新增 Tauri 能力配置。
- 三个插件 id 固定为 `com.desktoppet.pomodoro`、`com.desktoppet.notes`、`com.desktoppet.weather`。

## Review Focus

- 同名覆盖安装时新版本入口缺失 → 旧版本必须仍然可加载，不能被删掉（Task 2 测试 `invalid_new_version_keeps_installed_one`）。
- 用户选中的目录就是 `plugins/` 里已安装的插件 → 必须拒绝，否则替换会毁掉复制源（Task 2 测试 `rejects_package_inside_plugins_root`）。
- 卸载后立刻重装同一插件 → 必须是空数据，不能命中内存缓存（Task 3 测试 `forget_drops_cached_store_and_stops_writing_back`）。
- 清单 id 与目录名不一致、卡片 `w > 8`、入口缺失 → 装不进去且列表给出错误（Task 2 复用 `scan_one`，Task 10 守门测试）。
- 天气接口返回未知 code、零下温度 → 有兜底文案，不出现 `undefined` 或 `-0°`（Task 9 测试 `describeWeather` / `formatTemperature`）。

---

### Task 1: 抽出单目录扫描 `scan_one`

**Files:**
- Modify: `src-tauri/src/plugins.rs`（`scan_at` 的循环体 + 测试模块）
- Test: `src-tauri/src/plugins.rs`（同文件 `#[cfg(test)] mod tests`）

**Interfaces:**
- Produces: `pub fn scan_one(dir: &Path) -> ScannedPlugin` —— 校验并扫描单个插件目录；失败时只填 `error`，不 panic。Task 2 用它校验 staging。

- [ ] **Step 1: 写失败测试**

在 `src-tauri/src/plugins.rs` 的 tests 模块末尾加：

```rust
#[test]
fn scan_one_scans_a_single_plugin_dir() {
    let root = tmp_root("scanone");
    write_plugin(&root, "com.test.hello", OK_MANIFEST, "export function activate(){}");
    let one = scan_one(&root.join("com.test.hello"));
    assert!(one.error.is_none());
    assert_eq!(one.manifest.as_ref().unwrap().id, "com.test.hello");
    fs::remove_dir_all(&root).unwrap();
}

#[test]
fn scan_one_rejects_unsafe_dir_name() {
    let root = tmp_root("scanone-bad");
    let dir = root.join(".hidden");
    fs::create_dir_all(&dir).unwrap();
    let one = scan_one(&dir);
    assert!(one.manifest.is_none());
    assert!(one.error.unwrap().contains("合法的插件 id"));
    fs::remove_dir_all(&root).unwrap();
}
```

- [ ] **Step 2: 运行，确认编译失败**

Run: `cargo test --manifest-path src-tauri/Cargo.toml scan_one`
Expected: 编译错误 `cannot find function scan_one`

- [ ] **Step 3: 把 `scan_at` 循环体搬进 `scan_one`**

`scan_one(dir: &Path) -> ScannedPlugin` 负责：目录名 → `is_safe_token` → 读清单 → `validate_manifest` → `main` 缺省 `index.js`、`is_safe_relative` → 入口存在且不超 `MAX_SOURCE_BYTES` → 成功返回带 `manifest`/`warnings` 的 `ScannedPlugin`。`scan_at` 只保留 `read_dir` + 排序 + `dirs.iter().map(scan_one)`，行为与原来逐条一致。

- [ ] **Step 4: 运行全部 Rust 测试**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: 全绿，含原有 `scan_at` 的 8 个测试

- [ ] **Step 5: 提交**

```bash
git add src-tauri/src/plugins.rs
git commit -m "refactor: extract single-directory plugin scan"
```

---

### Task 2: 覆盖安装（staging 校验后替换）

**Files:**
- Modify: `src-tauri/src/plugin_admin.rs`
- Test: `src-tauri/src/plugin_admin.rs`（tests 模块）

**Interfaces:**
- Consumes: `plugins::scan_one`（Task 1）
- Produces: `pub struct InstallOutcome { pub id: String, pub replaced: bool }`（`Serialize` + `rename_all = "camelCase"`）；`pub fn install_from(package_dir: &Path, plugins_root: &Path, staging_root: &Path) -> Result<InstallOutcome, String>`；Tauri 命令 `plugin_install` 返回 `Result<InstallOutcome, String>`。

- [ ] **Step 1: 写失败测试**

先把 tests 模块里的清单常量换成带 `contributes.cards` 的合法版本（现有 `{"id":"com.test.x","name":"X"}` 会被新的完整校验拒绝）：

```rust
const VALID_MANIFEST: &str = r#"{"id":"com.test.x","name":"X","contributes":{"cards":[
    {"id":"c","title":"C","sizes":[{"id":"s","w":1,"h":1}]}]}}"#;
```

再加四个测试：

```rust
#[test]
fn install_overwrites_existing_and_reports_replaced() {
    let pkg = temp_dir("ow-pkg");
    let root = temp_dir("ow-root");
    let staging = temp_dir("ow-staging");
    fs::write(pkg.join("manifest.json"), VALID_MANIFEST).unwrap();
    fs::write(pkg.join("index.js"), "export function activate() {}").unwrap();

    let first = install_from(&pkg, &root, &staging).unwrap();
    assert_eq!(first.id, "com.test.x");
    assert!(!first.replaced);

    fs::write(pkg.join("index.js"), "export const V = 2").unwrap();
    let second = install_from(&pkg, &root, &staging).unwrap();
    assert!(second.replaced);
    assert!(fs::read_to_string(root.join("com.test.x/index.js")).unwrap().contains("V = 2"));
}

#[test]
fn invalid_new_version_keeps_installed_one() {
    let pkg = temp_dir("bad-pkg");
    let root = temp_dir("bad-root");
    let staging = temp_dir("bad-staging");
    fs::write(pkg.join("manifest.json"), VALID_MANIFEST).unwrap();
    fs::write(pkg.join("index.js"), "export function activate() {}").unwrap();
    install_from(&pkg, &root, &staging).unwrap();

    fs::remove_file(pkg.join("index.js")).unwrap();
    let err = install_from(&pkg, &root, &staging).unwrap_err();
    assert!(err.contains("index.js"));
    assert!(fs::read_to_string(root.join("com.test.x/index.js")).unwrap().contains("activate"));
}

#[test]
fn rejects_package_inside_plugins_root() {
    let root = temp_dir("self-root");
    let pkg = root.join("com.test.x");
    fs::create_dir_all(&pkg).unwrap();
    fs::write(pkg.join("manifest.json"), VALID_MANIFEST).unwrap();
    fs::write(pkg.join("index.js"), "export function activate() {}").unwrap();
    let staging = temp_dir("self-staging");

    assert!(install_from(&pkg, &root, &staging).is_err());
    assert!(pkg.join("index.js").exists());
}

#[test]
fn stale_staging_dir_does_not_block_reinstall() {
    let pkg = temp_dir("stale-pkg");
    let root = temp_dir("stale-root");
    let staging = temp_dir("stale-staging");
    fs::write(pkg.join("manifest.json"), VALID_MANIFEST).unwrap();
    fs::write(pkg.join("index.js"), "export function activate() {}").unwrap();

    fs::create_dir_all(staging.join("com.test.x")).unwrap();
    fs::write(staging.join("com.test.x/junk.txt"), "x").unwrap();
    install_from(&pkg, &root, &staging).unwrap();
    assert!(!staging.join("com.test.x/junk.txt").exists());
}
```

- [ ] **Step 2: 运行，确认失败**

Run: `cargo test --manifest-path src-tauri/Cargo.toml plugin_admin`
Expected: 编译失败（`install_from` 参数数量不匹配 / 没有 `replaced` 字段）

- [ ] **Step 3: 实现安装流程**

`install_from` 依次：目录存在 → 读并解析 `manifest.json` → `is_safe_token` → 若 `plugins_root` 存在，`canonicalize` 后拒绝 `package_dir` 位于其内部（返回 `"不能从插件目录安装"`）→ `target = plugins_root.join(&id)`、`replaced = target.exists()` → 清 `staging_root.join(&id)` 残留 → `copy_tree(package_dir, staging)` → `plugins::scan_one(&staging)`，`error` 非空则以该错误返回（此时 `target` 未动）→ `remove_dir_all(target)`（存在时）→ `fs::create_dir_all(plugins_root)` → `fs::rename(staging, target)` → 返回 `InstallOutcome`。`InstallOutcome` 需要 `use serde::Serialize;`。

`plugin_install` 里 `staging_root` 取 `app.path().app_data_dir()?.join("plugin-staging")`，并把 `InstallOutcome` 直接作为返回值。删掉旧的"同名插件已安装"分支。

- [ ] **Step 4: 运行测试**

Run: `cargo test --manifest-path src-tauri/Cargo.toml plugin_admin`
Expected: 5 个测试全绿

- [ ] **Step 5: 提交**

```bash
git add src-tauri/src/plugin_admin.rs
git commit -m "feat: install plugins by staging and replacing"
```

---

### Task 3: 卸载驱逐内存缓存

**Files:**
- Modify: `src-tauri/src/plugin_store.rs`（`impl PluginManager` + tests）
- Modify: `src-tauri/src/plugin_admin.rs`（`plugin_uninstall`）

**Interfaces:**
- Produces: `pub fn forget(&self, plugin_id: &str)` —— 从 `entries` 移除该插件的缓存条目，不落盘。

- [ ] **Step 1: 写失败测试**

在 `src-tauri/src/plugin_store.rs` 的 tests 模块加（沿用文件内已有的 `fs`、`Value` 导入）：

```rust
#[test]
fn forget_drops_cached_store_and_stops_writing_back() {
    let root = temp_path();
    let manager = PluginManager::new(root.clone());
    manager.set("p", Some("i1"), "k", Some(Value::from(1))).unwrap();
    manager.flush("p");
    assert!(root.join("p/data.json").exists());

    manager.forget("p");
    assert!(manager.get("p", Some("i1"), "k").is_none());

    fs::remove_dir_all(root.join("p")).unwrap();
    manager.tick();
    manager.flush_all();
    assert!(!root.join("p").exists());
}
```

- [ ] **Step 2: 运行，确认失败**

Run: `cargo test --manifest-path src-tauri/Cargo.toml forget_drops`
Expected: 编译失败 `no method named forget`

- [ ] **Step 3: 实现 `forget` 并接到卸载**

`forget` 只做 `self.entries.lock().unwrap().remove(plugin_id);`，不 flush（目录马上要删）。`plugin_uninstall` 在 `remove_dir_all` 之前加：

```rust
if let Some(manager) = app.try_state::<crate::plugin_store::PluginManager>() {
    manager.forget(&plugin_id);
}
```

- [ ] **Step 4: 运行测试**

Run: `cargo test --manifest-path src-tauri/Cargo.toml plugin_store`
Expected: 全绿，含新测试

- [ ] **Step 5: 提交**

```bash
git add src-tauri/src/plugin_store.rs src-tauri/src/plugin_admin.rs
git commit -m "fix: drop plugin store cache on uninstall"
```

---

### Task 4: 前端安装结果与设置页文案

**Files:**
- Modify: `src/services/plugin-admin.ts`（`installPlugin`）
- Modify: `src/services/plugin-admin.test.ts`
- Modify: `src/windows/settings/PluginsPane.vue`

**Interfaces:**
- Produces: `export interface InstallOutcome { id: string; replaced: boolean }`；`installPlugin(deps?: { invokeFn?: Invoker }): Promise<InstallOutcome>`。

- [ ] **Step 1: 写失败测试**

在 `src/services/plugin-admin.test.ts` 的 import 行补上 `installPlugin`，并加（该文件目前没有安装相关测试）：

```ts
it('安装把覆盖标记原样带回来', async () => {
  const calls: string[] = []
  const outcome = await installPlugin({
    invokeFn: async (cmd) => {
      calls.push(cmd)
      return { id: 'com.test.x', replaced: true }
    },
  })
  expect(calls).toEqual(['plugin_install'])
  expect(outcome).toEqual({ id: 'com.test.x', replaced: true })
})
```

- [ ] **Step 2: 运行，确认失败**

Run: `pnpm exec vitest run src/services/plugin-admin.test.ts`
Expected: 失败，`outcome` 是字符串 `'com.test.x'`（或类型报错）

- [ ] **Step 3: 改返回类型与提示文案**

`plugin-admin.ts` 加 `InstallOutcome` 接口，`installPlugin` 返回 `Promise<InstallOutcome>`，不再 `as string`。`PluginsPane.vue` 的 `install()` 改为：

```ts
const result = await installPlugin()
resetPluginActivation(result.id)
error.value = result.replaced
  ? `已更新 ${result.id}，回面板即可看到新行为`
  : `已安装 ${result.id}，回面板添加卡片`
```

- [ ] **Step 4: 运行测试与类型检查**

Run: `pnpm exec vitest run src/services/plugin-admin.test.ts && pnpm exec vue-tsc --noEmit`
Expected: 测试通过，类型检查无输出

- [ ] **Step 5: 提交**

```bash
git add src/services/plugin-admin.ts src/services/plugin-admin.test.ts src/windows/settings/PluginsPane.vue
git commit -m "feat: report whether install replaced an existing plugin"
```

---

### Task 5: 插件消失时关掉它的组件窗口

**Files:**
- Modify: `src/windows/PanelWindow.vue`（`refreshFromSettings` 附近）

**Interfaces:**
- Consumes: `closeCardWindow(instanceId: string): Promise<void>`（`src/services/card-windows.ts` 已有）、`cardOf(instanceId)`、`items`。

- [ ] **Step 1: 加函数并接线**

在 `refreshFromSettings` 上方加：

```ts
function closeWindowsOfMissingPlugins(next: { cards: CardSpec[] }): void {
  const alive = new Set(next.cards.map((card) => card.pluginId))
  for (const item of items.value) {
    const card = cardOf(item.i)
    if (card && !alive.has(card.pluginId)) void closeCardWindow(item.i)
  }
}
```

`refreshFromSettings` 里在 `cards.value = catalog.cards` **之前**调用 `closeWindowsOfMissingPlugins(catalog)`；从 `../services/card-windows` 的导入语句里补 `closeCardWindow`。

- [ ] **Step 2: 类型检查**

Run: `pnpm exec vue-tsc --noEmit`
Expected: 无输出（`CardSpec` 已在文件中导入，`cardOf`/`items` 在作用域内）

- [ ] **Step 3: 提交**

```bash
git add src/windows/PanelWindow.vue
git commit -m "fix: close card windows of plugins that disappeared"
```

---

### Task 6: 清空内置插件内容

**Files:**
- Delete: `src/lib/demo-cards.ts`
- Delete: `src/plugins/pomodoro.ts`
- Modify: `src/plugins/builtin.ts`
- Test: `src/services/plugin-registry.test.ts`

**Interfaces:**
- Produces: `BUILTIN_PLUGINS: BuiltinPlugin[]` 为空数组；`PluginCatalog`/`builtinModules`/`CardModuleStatus` 保持不变（spec §6.2 保留机制）。

- [ ] **Step 1: 写失败测试**

在 `src/services/plugin-registry.test.ts` 加：

```ts
describe('loadPluginCatalog', () => {
  it('没有内置插件时，非 Tauri 环境只留告警不留卡片', async () => {
    const catalog = await loadPluginCatalog()
    expect(catalog.cards).toEqual([])
    expect(catalog.warnings.length).toBeGreaterThan(0)
  })
})
```

同时补 `import { loadPluginCatalog } from './plugin-registry'`。

- [ ] **Step 2: 运行，确认失败**

Run: `pnpm exec vitest run src/services/plugin-registry.test.ts`
Expected: 失败，`catalog.cards` 里有 5 张内置卡

- [ ] **Step 3: 删内容、留机制**

删除两个文件；`builtin.ts` 只剩类型与空数组：

```ts
export const BUILTIN_PLUGINS: BuiltinPlugin[] = []
```

注释写明：暂不随宿主内置插件，三个示例插件走 `plugins/` 磁盘安装；`module` 缺省时卡片由宿主画标题的降级路径仍然保留。

- [ ] **Step 4: 运行测试与类型检查**

Run: `pnpm test && pnpm exec vue-tsc --noEmit`
Expected: 全绿；若有测试引用 `DEMO_CARDS`/`POMODORO_CARD`，按编译错误逐个改掉引用，不改断言语义

- [ ] **Step 5: 提交**

```bash
git add -A src/plugins/builtin.ts src/lib/demo-cards.ts src/plugins/pomodoro.ts src/services/plugin-registry.test.ts
git commit -m "chore: ship no built-in plugin cards"
```

---

### Task 7: 番茄钟插件

**Files:**
- Create: `plugins/com.desktoppet.pomodoro/manifest.json`
- Create: `plugins/com.desktoppet.pomodoro/index.js`
- Modify: `tsconfig.json`（`"allowJs": true`）
- Test: `src/services/plugin-pomodoro.test.ts`

**Interfaces:**
- Produces: 具名导出 `FOCUS_SECONDS = 1500`、`formatRemaining(seconds: number): string`、`activate(ctx)`；storage 键 `completed`（number）。

- [ ] **Step 1: 写失败测试**

`src/services/plugin-pomodoro.test.ts`：

```ts
import { describe, expect, it } from 'vitest'
import { FOCUS_SECONDS, formatRemaining } from '../../plugins/com.desktoppet.pomodoro/index.js'

describe('番茄钟插件', () => {
  it('把剩余秒数格式化成 MM:SS', () => {
    expect(formatRemaining(1500)).toBe('25:00')
    expect(formatRemaining(65)).toBe('01:05')
    expect(formatRemaining(0)).toBe('00:00')
  })

  it('负数按 0 处理，不出现 -1:00', () => {
    expect(formatRemaining(-3)).toBe('00:00')
  })

  it('专注时长是 25 分钟', () => {
    expect(FOCUS_SECONDS).toBe(1500)
  })
})
```

同时在 `tsconfig.json` 的 `compilerOptions` 加 `"allowJs": true`（测试要从 TS import 插件的 JS 纯函数）。

- [ ] **Step 2: 运行，确认失败**

Run: `pnpm exec vitest run src/services/plugin-pomodoro.test.ts`
Expected: 失败，找不到模块

- [ ] **Step 3: 写清单与入口**

`manifest.json`：

```json
{
  "id": "com.desktoppet.pomodoro",
  "name": "番茄钟",
  "version": "0.1.0",
  "main": "index.js",
  "engines": { "pet": "^1.0.0" },
  "contributes": {
    "cards": [
      {
        "id": "pomodoro",
        "title": "番茄钟",
        "defaultSize": "small",
        "sizes": [
          { "id": "small", "w": 2, "h": 2, "label": "小" },
          { "id": "medium", "w": 3, "h": 3, "label": "中" }
        ]
      }
    ]
  }
}
```

`index.js`（无 import、顶层不碰 DOM）：导出 `FOCUS_SECONDS`、`formatRemaining`、`activate`。`activate(ctx)` 里 `ctx.registerCard('pomodoro', { mount(el, card) { … } })`；`mount` 内渲染时间、开始/暂停/继续、重置两个按钮与"已完成 N 次"；`card.size.cols <= 2` 时隐藏重置按钮；倒计时归零时调用 `card.services.notify({ title: '专注结束', body: '25 分钟专注完成，休息一下' })`、`card.services.pet.say('专注结束，休息一下')`，并把 `completed` 计数 +1 写入 `card.services.storage.set('completed', n)`；挂载时用 `storage.get('completed')` 初始化；返回清理函数（清 interval、移除按钮监听）。样式用 `document.createElement('style')` 注入 `el`，类名沿用 `pomo-*`。

- [ ] **Step 4: 运行测试**

Run: `pnpm exec vitest run src/services/plugin-pomodoro.test.ts && pnpm exec vue-tsc --noEmit`
Expected: 3 个测试通过，类型检查无输出

- [ ] **Step 5: 提交**

```bash
git add plugins/com.desktoppet.pomodoro tsconfig.json src/services/plugin-pomodoro.test.ts
git commit -m "feat: add pomodoro disk plugin"
```

---

### Task 8: 随手记插件

**Files:**
- Create: `plugins/com.desktoppet.notes/manifest.json`
- Create: `plugins/com.desktoppet.notes/index.js`
- Test: `src/services/plugin-notes.test.ts`

**Interfaces:**
- Produces: 具名导出 `PLACEHOLDER = '写点什么'`、`DEBOUNCE_MS = 400`、`activate(ctx)`；storage 键 `text`（string）。

- [ ] **Step 1: 写失败测试**

```ts
import { describe, expect, it } from 'vitest'
import { DEBOUNCE_MS, PLACEHOLDER } from '../../plugins/com.desktoppet.notes/index.js'

describe('随手记插件', () => {
  it('占位提示与防抖时长是定值', () => {
    expect(PLACEHOLDER).toBe('写点什么')
    expect(DEBOUNCE_MS).toBe(400)
  })
})
```

- [ ] **Step 2: 运行，确认失败**

Run: `pnpm exec vitest run src/services/plugin-notes.test.ts`
Expected: 失败，找不到模块

- [ ] **Step 3: 写清单与入口**

`manifest.json`：

```json
{
  "id": "com.desktoppet.notes",
  "name": "随手记",
  "version": "0.1.0",
  "main": "index.js",
  "contributes": {
    "cards": [
      {
        "id": "note",
        "title": "随手记",
        "defaultSize": "medium",
        "sizes": [
          { "id": "small", "w": 2, "h": 2, "label": "小" },
          { "id": "medium", "w": 2, "h": 3, "label": "中" },
          { "id": "large", "w": 3, "h": 3, "label": "大" }
        ],
        "window": { "defaultWidth": 520, "defaultHeight": 420, "minWidth": 320, "minHeight": 260 }
      }
    ]
  }
}
```

`index.js`：整张卡一个 `<textarea>`（宽高 100%、`resize: none`、无边框、透明底、`color: var(--dp-color-on-surface)`、`font: inherit`、`padding: 4px`、`box-sizing: border-box`），`placeholder = PLACEHOLDER`；挂载时 `card.services.storage.get('text')` 取字符串填入；`input` 事件 400ms 防抖后 `storage.set('text', value)`；`onDispose` 里清定时器并把未落盘的文本立即写入（不 await）；写入失败时在右下角显示"未保存"，下次成功清除。返回值同时用于清理 listener 与定时器。

- [ ] **Step 4: 运行测试**

Run: `pnpm exec vitest run src/services/plugin-notes.test.ts && pnpm exec vue-tsc --noEmit`
Expected: 通过

- [ ] **Step 5: 提交**

```bash
git add plugins/com.desktoppet.notes src/services/plugin-notes.test.ts
git commit -m "feat: add quick note disk plugin"
```

---

### Task 9: 天气插件

**Files:**
- Create: `plugins/com.desktoppet.weather/manifest.json`
- Create: `plugins/com.desktoppet.weather/index.js`
- Test: `src/services/plugin-weather.test.ts`

**Interfaces:**
- Produces: 具名导出 `REFRESH_MS = 1_800_000`、`TIMEOUT_MS = 8000`、`describeWeather(code: number): { label: string; glyph: string }`、`formatTemperature(celsius: number): string`、`buildGeocodeUrl(city: string): string`、`buildForecastUrl(latitude: number, longitude: number): string`、`activate(ctx)`；storage 键 `city`（`{ name, latitude, longitude }`）与 `last`（`{ temperature, code, humidity, wind, tmax, tmin, at }`）。

- [ ] **Step 1: 写失败测试**

```ts
import { describe, expect, it } from 'vitest'
import {
  buildForecastUrl,
  buildGeocodeUrl,
  describeWeather,
  formatTemperature,
} from '../../plugins/com.desktoppet.weather/index.js'

describe('天气插件', () => {
  it('已知天气码给中文与图标，未知码有兜底', () => {
    expect(describeWeather(0)).toEqual({ label: '晴', glyph: '☀' })
    expect(describeWeather(61)).toEqual({ label: '雨', glyph: '☂' })
    expect(describeWeather(999)).toEqual({ label: '未知', glyph: '?' })
  })

  it('温度四舍五入且不出现 -0°', () => {
    expect(formatTemperature(21.6)).toBe('22°')
    expect(formatTemperature(-3.4)).toBe('-3°')
    expect(formatTemperature(-0.4)).toBe('0°')
  })

  it('地理编码地址带编码后的城市名', () => {
    expect(buildGeocodeUrl('上海')).toBe(
      'https://geocoding-api.open-meteo.com/v1/search?name=%E4%B8%8A%E6%B5%B7&count=1&language=zh&format=json'
    )
  })

  it('预报地址用四位小数坐标', () => {
    expect(buildForecastUrl(31.23044, 121.4737)).toBe(
      'https://api.open-meteo.com/v1/forecast?latitude=31.2304&longitude=121.4737' +
        '&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m' +
        '&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1'
    )
  })
})
```

- [ ] **Step 2: 运行，确认失败**

Run: `pnpm exec vitest run src/services/plugin-weather.test.ts`
Expected: 失败，找不到模块

- [ ] **Step 3: 写清单与入口**

`manifest.json`：

```json
{
  "id": "com.desktoppet.weather",
  "name": "天气",
  "version": "0.1.0",
  "main": "index.js",
  "contributes": {
    "cards": [
      {
        "id": "weather",
        "title": "天气",
        "defaultSize": "wide",
        "sizes": [
          { "id": "wide", "w": 2, "h": 2, "label": "宽" },
          { "id": "tall", "w": 2, "h": 3, "label": "高" }
        ],
        "window": { "defaultWidth": 520, "defaultHeight": 420, "minWidth": 320, "minHeight": 260 }
      }
    ]
  }
}
```

`index.js`：`describeWeather` 覆盖 0/1/2/3/45/51/61/71/80/95 这几类（其余返回 `{ label: '未知', glyph: '?' }`）。`mount` 三种状态：无城市时渲染输入框 + "确定"（文案"输入城市，例如 上海"）；查询中显示"正在查…"；有数据显示城市名、`formatTemperature`、`describeWeather` 的 label/glyph、高低温、湿度、风速、"更新于 HH:MM"。请求用 `AbortController` + `setTimeout(TIMEOUT_MS)`，失败时若有 `last` 快照就渲染快照 + "更新失败"，否则显示"取不到天气，检查网络后重试"；城市无结果时提示"没找到这个城市"且保留已存城市。挂载后每 `REFRESH_MS` 自动刷新一次，并提供一个刷新按钮；清理函数要清 interval、清超时定时器和 DOM 监听。

- [ ] **Step 4: 运行测试**

Run: `pnpm exec vitest run src/services/plugin-weather.test.ts && pnpm exec vue-tsc --noEmit`
Expected: 4 个测试通过

- [ ] **Step 5: 提交**

```bash
git add plugins/com.desktoppet.weather src/services/plugin-weather.test.ts
git commit -m "feat: add weather disk plugin"
```

---

### Task 10: 插件目录守门测试

**Files:**
- Test: `src/services/plugin-on-disk.test.ts`

**Interfaces:**
- Consumes: `plugins/*/manifest.json`、`plugins/*/index.js`（Task 7–9 产出）

- [ ] **Step 1: 写测试（此时应通过，它是回归守卫）**

```ts
import { describe, expect, it } from 'vitest'
import type { PluginManifest } from './plugin-registry'

const manifests = import.meta.glob('../../plugins/*/manifest.json', {
  eager: true,
  import: 'default',
}) as Record<string, PluginManifest>

const sources = import.meta.glob('../../plugins/*/index.js', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

function dirName(path: string): string {
  const parts = path.split('/')
  return parts[parts.length - 2]
}

describe('plugins/ 下的插件必须能装进去', () => {
  it('至少有三个示例插件', () => {
    expect(Object.keys(manifests).length).toBeGreaterThanOrEqual(3)
  })

  it.each(Object.keys(manifests))('%s 的清单与入口自洽', (path) => {
    const manifest = manifests[path]
    const dir = dirName(path)
    expect(manifest.id).toBe(dir)
    expect(dir).toMatch(/^[A-Za-z0-9][A-Za-z0-9._-]*$/)

    const cards = manifest.contributes?.cards ?? []
    expect(cards.length).toBeGreaterThan(0)
    for (const card of cards) {
      expect(card.sizes.length).toBeGreaterThan(0)
      for (const size of card.sizes) {
        expect(size.w).toBeGreaterThanOrEqual(1)
        expect(size.w).toBeLessThanOrEqual(8)
        expect(size.h).toBeGreaterThanOrEqual(1)
      }
    }

    const main = manifest.main ?? 'index.js'
    const source = sources[path.replace('manifest.json', main)]
    expect(source).toBeTruthy()
    expect(source).toContain('export function activate')
    expect(source).not.toMatch(/^import\s/m)
  })
})
```

- [ ] **Step 2: 运行**

Run: `pnpm exec vitest run src/services/plugin-on-disk.test.ts`
Expected: PASS（3 个插件各一条 + 总数一条）

- [ ] **Step 3: 提交**

```bash
git add src/services/plugin-on-disk.test.ts
git commit -m "test: guard plugin folders against install-time breakage"
```

---

### Task 11: 文档

**Files:**
- Modify: `docs/plugin-guide.md`
- Modify: `README.md`

- [ ] **Step 1: 修正插件指南与代码不符的地方**

按 spec §6.4 逐条改：macOS 安装路径改成 `~/Library/Application Support/com.qingyi.desktoppet/plugins/`；删掉 `@dp/plugin-api` / `defineVueCard` 的 Vue 适配写法（插件只用原生 DOM）；删掉"命令出现在宠物右键菜单"（命令只能由插件自己 `services.commands.run` 触发）；删掉"开发模式把 `main` 指向 dev server"（绝对路径会被拒绝）；删掉"`engines.pet` 不匹配就不加载"（实际未校验）；新增"覆盖安装"一节：同名再装即更新，改完插件回面板即可看到新行为，数据不受影响。

- [ ] **Step 2: README 加安装三步**

设置 → 插件 → 从目录安装（选 `plugins/` 下任一目录）→ 回面板在"添加卡片"里添加。顺手列出三个示例插件的 id。

- [ ] **Step 3: 核对没有残留的错误说法**

Run: `grep -n "defineVueCard\|右键菜单\|dev server\|DesktopPet/plugins" docs/plugin-guide.md README.md`
Expected: 无输出

- [ ] **Step 4: 提交**

```bash
git add docs/plugin-guide.md README.md
git commit -m "docs: correct plugin guide and add install steps"
```

---

### Task 12: 全量验证

**Files:** 无（只跑命令）

- [ ] **Step 1: 前端测试与类型检查**

Run: `pnpm test && pnpm exec vue-tsc --noEmit`
Expected: 全部通过，类型检查无输出

- [ ] **Step 2: Rust 测试**

Run: `cargo test --manifest-path src-tauri/Cargo.toml`
Expected: 全部通过

- [ ] **Step 3: 手动验收（spec §7 的 10 步）**

`pnpm tauri dev` 后逐条走：空面板 → 装随手记 → 写字 → 切页面/重启后仍在 → 改插件文案重装显示"已更新"且文字没丢 → 装番茄钟（通知 + 宠物说话 + 计数）→ 装天气（输城市出数据；断网刷新显示快照 + "更新失败"）→ 禁用随手记卡片变"卡片不可用" → 卸载后重装为空 → 删掉旧 `builtin.focus:pomodoro` 的降级卡片。

- [ ] **Step 4: 提交（如有收尾改动）**

```bash
git add -A
git commit -m "chore: finish disk plugin verification"
```
