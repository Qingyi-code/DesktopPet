# 面板壁纸与毛玻璃卡片 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 功能面板背景可选「跟随主题 / 自定义图片」；选图后壁纸铺满面板，卡片以可调透明度 + 可调高斯模糊透出壁纸；调节入口在设置 → 主题 → 「主题设置」。

**Architecture:** 壁纸文件由 Rust 命令拷贝进 `appData/wallpaper/`，前端经 asset 协议渲染为面板窗口背景图层；卡片用 CSS `backdrop-filter` 对该图层模糊。全部状态存 `settings.panel`，经现有 `SETTINGS_CHANGED_EVENT` 实时生效。

**Tech Stack:** Tauri 2（Rust + tauri_plugin_dialog）、Vue 3 + vite、vitest、cargo test。

**Spec:** `docs/superpowers/specs/2026-12-05-panel-wallpaper-design.md`

## Global Constraints

- 设置默认值只在前端 `src/services/settings.ts` 维护一份，Rust 不持有默认值表。
- 阻塞文件对话框必须放在 `#[tauri::command(async)]` 命令里（见 `theme_file.rs` 的主线程互锁注释）。
- asset 协议 scope 只加 `$APPDATA/wallpaper/**`，不放大范围。
- `cardOpacity` 钳制范围保持 0.3–1；`cardBlur` 钳制 0–40 px，默认 12；`background` 非法值回落 `'theme'`；`wallpaper` 非 string/null 回落 `null`。
- 组件窗口（`CardWindow.vue`）与设置窗口不接壁纸。
- 面板背景必须保留主题色兜底：`background-color` 与 `background-image` 分开写，壁纸图加载失败时不能透出桌面。
- 卡片模糊同时写 `-webkit-backdrop-filter` 与 `backdrop-filter`（WKWebView 兼容）。

## Review Focus

- 手改 `settings.json` 写入非法值（`background: "wallpaper"`、`cardBlur: -5`、`wallpaper: 42`）→ 合并时回落默认，面板与设置页不崩。测试：Task 1。
- 壁纸文件被手动删除 / asset URL 加载失败 → 面板仍显示主题背景色，布局正常。测试：Task 5 构建校验 + 手工验证。
- 选图对话框取消 → 设置与现有壁纸不变，界面无提示错误。测试：Task 4。
- 超大文件（>20 MB）与非图片扩展名 → Rust 侧拒绝并返回错误信息，不落盘。测试：Task 3。
- 切换新壁纸时旧文件清理失败 → 不阻断新壁纸生效。测试：Task 3。

---

### Task 1: settings.panel 新字段与合并钳制

**Files:**
- Modify: `src/services/settings.ts`
- Test: `src/services/settings.test.ts`

**Interfaces:**
- Consumes: 现有 `DEFAULT_SETTINGS` / `mergeRecord` / `clampNumber`。
- Produces: `Settings['panel']` 新增 `background: 'theme' | 'image'`、`wallpaper: string | null`、`cardBlur: number`；`DEFAULT_SETTINGS.panel` 值为 `{ cardOpacity: 1, showCardTitle: true, cols: 8, background: 'theme', wallpaper: null, cardBlur: 12 }`。后续任务按这些字段名读写。

- [ ] **Step 1: 写失败测试**

在 `src/services/settings.test.ts` 的 `describe('mergeSettings', ...)` 内追加：

```ts
it('panel 背景字段缺失时补默认值', () => {
  const s = mergeSettings({})
  expect(s.panel.background).toBe('theme')
  expect(s.panel.wallpaper).toBeNull()
  expect(s.panel.cardBlur).toBe(12)
})

it('非法背景模式回落 theme', () => {
  const s = mergeSettings({ panel: { background: 'wallpaper' } })
  expect(s.panel.background).toBe('theme')
})

it('wallpaper 只接受字符串或 null，其他回落 null', () => {
  expect(mergeSettings({ panel: { wallpaper: 'a.png' } }).panel.wallpaper).toBe('a.png')
  expect(mergeSettings({ panel: { wallpaper: 42 } }).panel.wallpaper).toBeNull()
})

it('cardBlur 钳制到 0–40', () => {
  expect(mergeSettings({ panel: { cardBlur: -5 } }).panel.cardBlur).toBe(0)
  expect(mergeSettings({ panel: { cardBlur: 80 } }).panel.cardBlur).toBe(40)
  expect(mergeSettings({ panel: { cardBlur: 'x' } }).panel.cardBlur).toBe(12)
})
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm test -- settings`
Expected: FAIL（`background` 为 `undefined` 等）

- [ ] **Step 3: 实现**

`src/services/settings.ts`：`Settings['panel']` 接口与 `DEFAULT_SETTINGS.panel` 按上面 Interfaces 的值补字段；`mergeSettings` 中现有 `const panel = ...` 之后追加（复用 `clampNumber`）：

```ts
panel.background = panel.background === 'image' ? 'image' : 'theme'
panel.wallpaper = typeof panel.wallpaper === 'string' ? panel.wallpaper : null
panel.cardBlur = clampNumber(panel.cardBlur, 0, 40, DEFAULT_SETTINGS.panel.cardBlur)
```

- [ ] **Step 4: 运行确认通过**

Run: `pnpm test -- settings`
Expected: PASS（含原有用例）

- [ ] **Step 5: Commit**

```bash
git add src/services/settings.ts src/services/settings.test.ts
git commit -m "feat: settings.panel 增加背景模式、壁纸与模糊度字段"
```

### Task 2: app-paths 增加壁纸 URL 解析

**Files:**
- Modify: `src/services/app-paths.ts`
- Test: `src/services/app-paths.test.ts`

**Interfaces:**
- Consumes: 现有 `PathResolver` / `normalizeRelPath` / `join`。
- Produces: `PathResolver.wallpaperUrl(name: string): string` — `name` 经 `normalizeRelPath` 校验后返回 `convert(join(appData, 'wallpaper', name))`，非法 `name` 返回 `''`。Task 5 的 PanelWindow 依赖此签名。

- [ ] **Step 1: 写失败测试**

在 `src/services/app-paths.test.ts` 追加（沿用该文件对 `createPathResolver` 的既有用例风格与 fake `convert`）：

```ts
it('wallpaperUrl 拼接 wallpaper 目录并校验路径', () => {
  const r = createPathResolver({ appData: '/data', convert: (p) => `asset:${p}` })
  expect(r.wallpaperUrl('123.png')).toBe('asset:/data/wallpaper/123.png')
  expect(r.wallpaperUrl('../etc/passwd')).toBe('')
  expect(r.wallpaperUrl('/abs.png')).toBe('')
  expect(r.wallpaperUrl('')).toBe('')
})
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm test -- app-paths`
Expected: FAIL（`wallpaperUrl` 不存在）

- [ ] **Step 3: 实现**

`PathResolver` 接口加 `wallpaperUrl(name: string): string` 注释一行「壁纸文件名 → asset URL」；`createPathResolver` 返回对象中按 Interfaces 实现该方法（模式与 `fileUrl` 相同，目录段为 `'wallpaper'`）。`EMPTY_RESOLVER` 补 `wallpaperUrl: () => ''`。

- [ ] **Step 4: 运行确认通过**

Run: `pnpm test -- app-paths`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/services/app-paths.ts src/services/app-paths.test.ts
git commit -m "feat: PathResolver 支持 wallpaperUrl"
```

### Task 3: Rust `wallpaper_import` 命令

**Files:**
- Create: `src-tauri/src/wallpaper.rs`
- Modify: `src-tauri/src/lib.rs`（`mod wallpaper;` + `invoke_handler` 注册 `wallpaper::wallpaper_import`）
- Modify: `src-tauri/tauri.conf.json`（`assetProtocol.scope` 追加 `"$APPDATA/wallpaper/**"`）
- Test: `src-tauri/src/wallpaper.rs` 内 `#[cfg(test)]`

**Interfaces:**
- Consumes: `tauri_plugin_dialog`（已在 `lib.rs` 注册）、`app.path().app_data_dir()`（同 `lib.rs` setup 用法）。
- Produces: 命令 `wallpaper_import(app: tauri::AppHandle, old_name: Option<String>) -> Result<Option<String>, String>`：取消返回 `Ok(None)`；成功返回 `Ok(Some(new_name))`，`new_name` 形如 `<SystemTime 纳秒>.<小写扩展名>`。Task 4 前端按此调用。

- [ ] **Step 1: 写失败测试**

`src-tauri/src/wallpaper.rs` 先写纯函数与测试（不依赖 tauri 运行时）：

```rust
pub const MAX_WALLPAPER_BYTES: u64 = 20 * 1024 * 1024;
pub const IMAGE_EXTS: [&str; 6] = ["png", "jpg", "jpeg", "webp", "gif", "bmp"];

/// 小写扩展名；不在白名单返回 None
pub fn image_extension(path: &std::path::Path) -> Option<String>;

/// 文件大小超 MAX_WALLPAPER_BYTES 报错
pub fn check_size(len: u64) -> Result<(), String>;

/// 仅接受单段文件名（无 / \ 与 ..）；合法返回 true
pub fn is_safe_name(name: &str) -> bool;

#[cfg(test)]
mod tests {
    #[test]
    fn extension_whitelist() { /* png/jpg 通过并小写化；txt、无扩展名返回 None */ }
    #[test]
    fn rejects_oversized_wallpaper() { /* 20MB+1 报错，含 "20 MB"；小文件 Ok */ }
    #[test]
    fn safe_name_rejects_traversal() { /* a.png true；../x、a/b、a\\b、空串 false */ }
    #[test]
    fn commands_must_not_run_on_the_main_thread() {
        assert!(include_str!("wallpaper.rs").contains("#[tauri::command(async)]"));
    }
}
```

- [ ] **Step 2: 运行确认失败**

Run: `cargo test --manifest-path src-tauri/Cargo.toml wallpaper`
Expected: 编译失败（函数不存在）

- [ ] **Step 3: 实现命令**

三个纯函数按测试实现；命令体照抄 `theme_file.rs::theme_import` 的模式：

```rust
#[tauri::command(async)]
pub fn wallpaper_import(
    app: tauri::AppHandle,
    old_name: Option<String>,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    // 1. dialog().file().add_filter("图片", &IMAGE_EXTS 全部大写小写形式).blocking_pick_file()
    //    取消 → Ok(None)
    // 2. check_size(metadata.len)？；image_extension 白名单校验
    // 3. dir = app_data_dir/wallpaper，fs::create_dir_all
    // 4. new_name = format!("{nanos}.{ext}")，nanos 取 SystemTime::now()；fs::copy
    // 5. old_name 经 is_safe_name 校验后 fs::remove_file(dir.join(old_name))，
    //    失败只 eprintln 记录，不影响返回
    // 6. Ok(Some(new_name))
}
```

`lib.rs` 加 `mod wallpaper;` 并在 `generate_handler!` 的 `theme_file::theme_export,` 之后注册 `wallpaper::wallpaper_import,`；`tauri.conf.json` 的 scope 数组追加 `"$APPDATA/wallpaper/**"`。

- [ ] **Step 4: 运行确认通过**

Run: `cargo test --manifest-path src-tauri/Cargo.toml wallpaper`
Expected: PASS；再跑 `cargo check --manifest-path src-tauri/Cargo.toml` 无错误

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/wallpaper.rs src-tauri/src/lib.rs src-tauri/tauri.conf.json
git commit -m "feat: wallpaper_import 命令与 asset scope"
```

### Task 4: 前端壁纸选取服务

**Files:**
- Create: `src/services/wallpaper.ts`
- Test: `src/services/wallpaper.test.ts`

**Interfaces:**
- Consumes: Task 3 的命令名 `wallpaper_import` 与返回形状；`theme-admin.ts` 的 `Invoker` 注入测试模式。
- Produces: `pickWallpaper(oldName: string | null, invokeFn?: Invoker): Promise<string | null>` — 成功返回新文件名，取消返回 `null`，命令返回形状不对当取消处理，调用失败抛 `Error('壁纸选取失败：…')`。Task 6 的 ThemePane 依赖此签名。

- [ ] **Step 1: 写失败测试**

```ts
import { describe, it, expect, vi } from 'vitest'
import { pickWallpaper } from './wallpaper'

describe('pickWallpaper', () => {
  it('成功返回新文件名', async () => {
    const invoke = vi.fn().mockResolvedValue('1.png')
    await expect(pickWallpaper(null, invoke)).resolves.toBe('1.png')
    expect(invoke).toHaveBeenCalledWith('wallpaper_import', { oldName: null })
  })

  it('取消与形状不对都返回 null', async () => {
    await expect(pickWallpaper('a.png', async () => null)).resolves.toBeNull()
    await expect(pickWallpaper('a.png', async () => 42)).resolves.toBeNull()
    await expect(pickWallpaper('a.png', async () => ({ name: 1 }))).resolves.toBeNull()
  })

  it('命令失败抛出可读错误', async () => {
    const invoke = vi.fn().mockRejectedValue('too big')
    await expect(pickWallpaper(null, invoke)).rejects.toThrow('壁纸选取失败')
  })
})
```

- [ ] **Step 2: 运行确认失败**

Run: `pnpm test -- wallpaper`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现**

`src/services/wallpaper.ts` 仿照 `theme-admin.ts`：`type Invoker = ...`、`invokeFn: Invoker = invoke as Invoker`；调用 `invokeFn('wallpaper_import', { oldName })`，返回值 `typeof === 'string'` 才算文件名。

- [ ] **Step 4: 运行确认通过**

Run: `pnpm test -- wallpaper`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/services/wallpaper.ts src/services/wallpaper.test.ts
git commit -m "feat: pickWallpaper 前端服务"
```

### Task 5: 面板渲染壁纸与卡片毛玻璃

**Files:**
- Modify: `src/components/WindowChrome.vue:25`（`.window-frame` 背景）
- Modify: `src/components/CardFrame.vue:16-25`（`.dp-card` 模糊）
- Modify: `src/windows/PanelWindow.vue:283-291`（`applyPanelSettings` 写新变量）

**Interfaces:**
- Consumes: Task 1 的 settings 字段；Task 2 的 `defaultResolver().wallpaperUrl(name)`；现有 `SETTINGS_CHANGED_EVENT` 监听（`applyPanelSettings` 已是唯一入口，改它即可全窗口生效）。
- Produces: CSS 变量契约 —— `--dp-panel-bg-image`（`url(...) center / cover no-repeat` 或移除）、`--dp-card-blur`（如 `'12px'`）。设置窗口与组件窗口不写这两个变量，走默认值，不受影响。

- [ ] **Step 1: 实现 WindowChrome 背景变量**

`.window-frame` 的 `background: var(--dp-color-surface);` 拆成两行（保留主题色兜底，图片层可独立卸载）：

```css
background-color: var(--dp-color-surface);
background-image: var(--dp-panel-bg-image, none);
```

- [ ] **Step 2: 实现 CardFrame 毛玻璃**

`.dp-card` 的 `background` 之后追加：

```css
-webkit-backdrop-filter: blur(var(--dp-card-blur, 0px));
backdrop-filter: blur(var(--dp-card-blur, 0px));
```

- [ ] **Step 3: 实现 applyPanelSettings 写变量**

`PanelWindow.vue` 顶部 import `defaultResolver`（`../services/app-paths`），在现有 `root.style.setProperty('--dp-card-opacity', ...)` 附近追加：

```ts
root.style.setProperty('--dp-card-blur', `${Math.round(settings.panel.cardBlur)}px`)
if (settings.panel.background === 'image' && settings.panel.wallpaper) {
  const url = defaultResolver().wallpaperUrl(settings.panel.wallpaper)
  root.style.setProperty('--dp-panel-bg-image', `url("${url}") center / cover no-repeat`)
} else {
  root.style.removeProperty('--dp-panel-bg-image')
}
```

- [ ] **Step 4: 类型与全量测试校验**

Run: `pnpm build && pnpm test`
Expected: `vue-tsc` 无错误、vite 构建成功、全部测试 PASS

- [ ] **Step 5: 手工验证（pnpm tauri dev）**

设置 → 主题 → 主题设置还不可调（Task 6 才有 UI）；临时把手改 `settings.json` 的 `panel.background` 置 `"image"`、`wallpaper` 置任意已存在文件名验证：壁纸铺满、卡片透出模糊壁纸、删掉壁纸文件后面板回落主题色不透黑。

- [ ] **Step 6: Commit**

```bash
git add src/components/WindowChrome.vue src/components/CardFrame.vue src/windows/PanelWindow.vue
git commit -m "feat: 面板壁纸图层与卡片毛玻璃渲染"
```

### Task 6: 主题页设置 UI 与面板页迁移

**Files:**
- Modify: `src/windows/settings/ThemePane.vue`（「主题设置」DpSection）
- Modify: `src/windows/settings/PanelPane.vue`（移除「卡片透明度」行与 `onOpacity`）
- Modify: `src/windows/settings/useSettings.ts`（若其 SettingsPatch 合并需感知新字段——先读，确认无需改动则跳过）

**Interfaces:**
- Consumes: Task 1 字段；Task 4 `pickWallpaper(oldName, invokeFn?)`；Task 2 `defaultResolver().wallpaperUrl`（预览缩略图）；现有 `props.apply(patch)` 提交流程（照抄 `setMode`/`onOpacity` 的模式）。
- Produces: 无新接口，纯 UI。

- [ ] **Step 1: ThemePane 增加控件**

在「主题设置」DpSection 的「明暗」行后追加三行（DpRow + hint 结构照抄现有行）：

1. `背景`：两个 `DpRadio`（name="panel-bg"，值 `theme`「跟随主题」/ `image`「自定义图片」），change 时 `commit({ panel: { background } })`；选 `image` 时同一行内显示「选择图片…」按钮与当前壁纸缩略图（`<img>`，src 用 `defaultResolver().wallpaperUrl(settings.panel.wallpaper ?? '')`，无壁纸时不渲染 img）。按钮 `@click` 调 `pickWallpaper(props.settings.panel.wallpaper)`：返回非 null 才 `commit({ panel: { background: 'image', wallpaper: name } })`；抛错时写 `notice.value`。
2. `模糊度`：`<input type="range" min="0" max="40" step="1">`，value 绑 `settings.panel.cardBlur`，`@change` 时 `Number()` 后 `commit({ panel: { cardBlur } })`，hint「0 – 40 px」。
3. `卡片透明度`：`<input type="range" min="0.3" max="1" step="0.1">`，value 绑 `settings.panel.cardOpacity`，`@change` 钳制 0.3–1 后 `commit({ panel: { cardOpacity } })`，hint「0.3 – 1」。

- [ ] **Step 2: PanelPane 移除旧入口**

删掉「卡片透明度」DpRow、`onOpacity` 函数与不再使用的相关代码；`props.settings`/`update` 其余行不动。

- [ ] **Step 3: 全量校验**

Run: `pnpm build && pnpm test`
Expected: 构建成功、测试 PASS

- [ ] **Step 4: 手工验证（pnpm tauri dev）**

依次验证：切「自定义图片」未选图时面板保持主题色；选图后面板立即出现壁纸（卡片模糊随之可见）；拖动模糊度与透明度滑块实时变化；切回「跟随主题」壁纸消失；取消文件对话框无任何变化；再选第二张图后旧图不残留（`appData/wallpaper/` 只有一个文件）。

- [ ] **Step 5: Commit**

```bash
git add src/windows/settings/ThemePane.vue src/windows/settings/PanelPane.vue
git commit -m "feat: 主题页壁纸与卡片外观调节，透明度入口迁至主题页"
```
