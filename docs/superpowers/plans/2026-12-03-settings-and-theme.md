# 设置界面与主题系统实施计划（M6）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 面板窗口里有一个真正可用的 `#/settings`，分通用 / 宠物 / 功能面板 / 插件 / 关于五组；主题从单个 JSON 编译成 CSS 变量，明暗模式与主题解耦，两个窗口同步切换。

**Architecture:** 设置是唯一事实源，住在 `<appData>/settings.json`，Rust 原子写；前端 `settings.ts` 负责默认值合并与读写，`useSettings` 组合式函数负责"改一项立刻存盘并广播 `dp://settings-changed`"；主题编译是纯函数，运行时只负责把 CSS 变量写到 `documentElement` 并监听广播。设置页是面板窗口内的一个 hash 路由，不开新窗口。

**Tech Stack:** Tauri 2（Rust + `tauri-plugin-autostart`）、Vue 3 `<script setup>`、TypeScript、Vitest。

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-pet-design.md` §8.6（设置界面）、§8.7（主题系统）、§8.9（settings.json 位置）

**取代关系：** `2026-12-03-pet-shell.md` 的 Task 2（设置存储）与 Task 6/7（主题）算法仍有效，但其中的接线路径（`src/pet/main.ts`、`src/panel/main.ts`）与当前 `src/main.ts` + `src/windows/*` 结构不符，以本计划为准。

## Global Constraints

- `settings.json` 位置 `<appData>/settings.json`；写盘 tmp → fsync → rename；解析失败改名为 `settings.json.bad` 并用默认值启动，绝不因设置文件坏掉而起不来。
- 密钥（LLM API Key）**不进** `settings.json`；本计划不含 LLM 分组（`llm` 服务尚未落地）。
- 所有改动即时生效并写盘，不设"保存"按钮。
- 主题只有一个内置 `default`，用户在 `themes/` 放 JSON 即被发现；主题只管颜色与圆角，宠物动画不受影响。
- 明暗模式（`system` / `light` / `dark`）与主题 id 相互独立。
- 中文文案；分组顺序固定：通用 → 宠物 → 功能面板 → 插件 → 关于。
- 测试先行；前端 `pnpm vitest run`，Rust `cargo test`。

## Review Focus

1. `settings.json` 里少一个字段（老版本写的文件）→ 用默认值补齐，不能因为 `undefined` 让界面显示 `NaN` 或 `undefined`。
2. `settings.json` 是 `"null"` 或 `[]` 而不是对象 → 同损坏处理，不抛异常。
3. 用户把主题 id 改成一个已删除的主题 → 回落 `default` 并保留原 id 在文件里（用户装回来还能生效）。
4. 面板与宠物窗口同时开着，改主题 → 两边都在下一次广播后变色，不需要重启。
5. 卸载一个正在被卡片使用的插件 → 卡片显示失败占位并提示"插件已卸载"，不崩溃、不残留布局条目。

---

### Task 1: 设置存储

**Files:**
- Create: `src-tauri/src/settings.rs`
- Modify: `src-tauri/src/lib.rs`（注册 `load_settings` / `save_settings`）
- Create: `src/services/settings.ts`、`src/services/settings.test.ts`
- Test: `src-tauri/src/settings.rs` 内 `mod tests`、`src/services/settings.test.ts`

**Interfaces:**
- Consumes: `layout.rs` 的原子写写法（同一份 tmp → rename 模式，不共用函数）
- Produces（Rust）:
  - `pub fn settings_path(root: &Path) -> PathBuf`（`root.join("settings.json")`）
  - `pub fn merge_defaults(raw: &Value, defaults: &Value) -> Value` —— 对象逐层递归合并，`raw` 里非对象值原样保留
  - `pub fn is_usable(raw: &Value) -> bool` —— 只有 JSON 对象算可用
  - `load_settings(app) -> Result<Value, String>`、`save_settings(app, settings: Value) -> Result<(), String>`
- Produces（前端，`src/services/settings.ts`）:
  - `type ColorMode = 'system' | 'light' | 'dark'`
  - `interface Settings { $version: 1; general: { language: 'zh-CN'; colorMode: ColorMode; themeId: string; closePanel: 'hide' | 'quit' }; pet: { scale: number; alwaysOnTop: boolean; idleRotateMs: [number, number]; positionMode: 'remember' | 'default' | 'per-monitor'; clickThrough: boolean }; panel: { cardOpacity: number; showCardTitle: boolean }; plugins: { disabled: string[] } }`
  - `const DEFAULT_SETTINGS: Settings`
  - `type SettingsPatch = { general?: Partial<Settings['general']>; pet?: Partial<Settings['pet']>; panel?: Partial<Settings['panel']>; plugins?: Partial<Settings['plugins']> }`
  - `mergeSettings(raw: unknown): Settings`
  - `loadSettings(invokeFn?: Invoker): Promise<Settings>`
  - `saveSettings(next: Settings, invokeFn?: Invoker): Promise<void>`

- [ ] **Step 1: 写失败的测试**

```rust
#[test]
fn missing_fields_fall_back_to_defaults() {
    let raw = serde_json::json!({ "general": { "themeId": "plain" } });
    let merged = merge_defaults(&raw, &serde_json::json!({ "general": { "themeId": "default", "colorMode": "system" } }));
    assert_eq!(merged["general"]["themeId"], "plain");
    assert_eq!(merged["general"]["colorMode"], "system");
}

#[test]
fn corrupt_file_is_renamed_bad_and_defaults_returned() {
    // 直接测纯函数：坏 JSON 由 load_at 处理，这里钉住"非对象也是坏"
    assert!(is_usable(&serde_json::json!("null")) == false);
    assert!(is_usable(&serde_json::json!([])) == false);
    assert!(is_usable(&serde_json::json!({ "$version": 1 })));
}
```

```ts
// src/services/settings.test.ts
it('缺失字段用默认值补齐', () => {
  const s = mergeSettings({ general: { themeId: 'plain' } })
  expect(s.general.themeId).toBe('plain')
  expect(s.general.colorMode).toBe('system')
  expect(s.pet.scale).toBe(1)
})

it('非对象输入整体回落默认值', () => {
  expect(mergeSettings('null')).toEqual(DEFAULT_SETTINGS)
  expect(mergeSettings([])).toEqual(DEFAULT_SETTINGS)
})

it('数组字段不会被对象合并吃掉', () => {
  const s = mergeSettings({ pet: { idleRotateMs: [1000, 2000] }, plugins: { disabled: ['a'] } })
  expect(s.pet.idleRotateMs).toEqual([1000, 2000])
  expect(s.plugins.disabled).toEqual(['a'])
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `cd src-tauri && cargo test settings::` 与 `pnpm vitest run src/services/settings.test.ts`
Expected: 前者编译失败（模块不存在），后者 FAIL（模块不存在）

- [ ] **Step 3: 实现**

Rust：`merge_defaults` 只在两边都是对象时递归，其余以 `raw` 为准。`load_settings` 读文件 → `is_usable`（必须是 JSON 对象）→ 否则 `rename` 成 `settings.json.bad` → 返回默认值（默认值由前端传入？**不**：Rust 返回文件内容或 `{}`，补默认值只在前端做，避免两处维护同一份默认表）。`save_settings` 实现原子写。

前端：`mergeSettings` 自己递归合并 `DEFAULT_SETTINGS`，数组直接替换；`loadSettings` 调 `load_settings` 后过 `mergeSettings`；`saveSettings` 先 `JSON.stringify` 预检（循环引用报错带字段名）再 `save_settings`。

- [ ] **Step 4: 跑测试确认通过**

Run: `cd src-tauri && cargo test settings:: && cargo build` 与 `pnpm vitest run src/services/settings.test.ts`
Expected: 全绿

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/settings.rs src-tauri/src/lib.rs src/services/settings.ts src/services/settings.test.ts
git commit -m "feat: add settings store with defaults merge"
```

---

### Task 2: `#/settings` 路由与骨架

**Files:**
- Create: `src/windows/settings/SettingsPage.vue`
- Create: `src/lib/route.ts`、`src/lib/route.test.ts`
- Modify: `src/windows/PanelWindow.vue`（⚙ 按钮、按 hash 切换视图、监听 `dp://open-settings`）
- Modify: `src/main.ts`（面板窗口初始化时读一次 hash）
- Test: `src/lib/route.test.ts`

**Interfaces:**
- Consumes: `loadSettings`（Task 1）
- Produces:
  - `parseRoute(hash: string): 'panel' | 'settings'` —— 未知值回落 `'panel'`
  - `toHash(route: 'panel' | 'settings'): string`
  - `SettingsPage.vue` props：`{ initialTab?: string }`
  - 事件：面板窗口监听 `dp://open-settings`（Rust `lifecycle::open_settings` 已在发）

- [ ] **Step 1: 写失败的测试**

```ts
it('未知 hash 回落面板', () => {
  expect(parseRoute('#/settings')).toBe('settings')
  expect(parseRoute('#/')).toBe('panel')
  expect(parseRoute('#/nope')).toBe('panel')
  expect(parseRoute('')).toBe('panel')
})
it('toHash 与 parseRoute 互逆', () => {
  expect(toHash('settings')).toBe('#/settings')
  expect(parseRoute(toHash('panel'))).toBe('panel')
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm vitest run src/lib/route.test.ts`
Expected: FAIL，模块不存在

- [ ] **Step 3: 实现路由与骨架**

`route.ts` 纯函数。`PanelWindow.vue`：`const route = ref(parseRoute(location.hash))`，`hashchange` 时更新；模板顶层 `v-if="route === 'panel'"` 现有网格 / `v-else` `<SettingsPage />`。⚙ 按钮 `@click="go('settings')"` → `location.hash = toHash('settings')`。设置页里 ← 返回按钮写回 `#/`。`SettingsPage.vue` 左侧分组导航（`通用/宠物/功能面板/插件/关于`）+ 右侧 `<slot>` 式分组组件，先全部渲染占位文本，后续任务逐个替换。监听 `dp://open-settings` 用 `@tauri-apps/api/event` 的 `listen`，在 `onUnmounted` 里 `unlisten`。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test && npx vue-tsc --noEmit`
Expected: 全绿

- [ ] **Step 5: 手动确认入口**

Run: `pnpm tauri dev`，点面板 ⚙ 或托盘"设置"
Expected: 面板窗口切到设置视图，五个分组可点，返回按钮回到网格

- [ ] **Step 6: Commit**

```bash
git add src/lib/route.ts src/lib/route.test.ts src/windows/settings/SettingsPage.vue src/windows/PanelWindow.vue src/main.ts
git commit -m "feat: add settings route and shell"
```

---

### Task 3: 主题编译与运行时

**Files:**
- Create: `src/theme/types.ts`、`src/theme/compile.ts`、`src/theme/compile.test.ts`
- Create: `src/theme/runtime.ts`、`src/theme/runtime.test.ts`
- Create: `src/theme/default.json`
- Modify: `src/main.ts`（两个窗口都初始化）、`src/styles/tokens.css`

**Interfaces:**
- Consumes: `Settings` / `loadSettings`（Task 1）
- Produces:
  - `type SchemeName = 'light' | 'dark'`
  - `interface ThemeFile { $version: number; id: string; name: string; shape?: Record<string, string>; schemes: Record<SchemeName, { colors: Record<string, string> }> }`
  - `compileTheme(raw: unknown, builtin: ThemeFile): { theme: ThemeFile; warnings: string[] }`
  - `resolveScheme(mode: ColorMode, systemIsDark: boolean): SchemeName`
  - `toCssVars(theme: ThemeFile, scheme: SchemeName): Record<string, string>` —— 键是完整变量名，如 `--dp-color-primary`
  - `createThemeRuntime(opts: { builtin: ThemeFile; custom: ThemeFile[]; systemDark: () => boolean; root?: HTMLElement; onSchemeResolved?: (s: SchemeName) => void }): { apply(themeId: string, mode: ColorMode): SchemeName; dispose(): void }`
  - `initThemeBridge(deps: { load: () => Promise<Settings>; listen: (cb: () => void) => Promise<() => void>; systemDark: () => boolean; custom?: ThemeFile[]; root?: HTMLElement }): Promise<{ apply(themeId: string, mode: ColorMode): SchemeName }>`

- [ ] **Step 1: 写失败的测试**

```ts
it('缺失 scheme 的字段用内置主题补，两个 scheme 都要独立完整', () => {
  const { theme, warnings } = compileTheme({ $version: 1, id: 'x', name: 'X', schemes: { light: { colors: { primary: '#111' } } } }, builtin)
  expect(theme.schemes.light.colors.primary).toBe('#111')
  expect(theme.schemes.dark.colors.primary).toBe(builtin.schemes.dark.colors.primary)
  expect(warnings.length).toBe(1)
})

it('id 非法或与内置重名时回落内置主题', () => {
  expect(compileTheme({ $version: 1, id: '', name: '', schemes: {} }, builtin).theme.id).toBe('default')
})

it('resolveScheme 三种模式', () => {
  expect(resolveScheme('system', true)).toBe('dark')
  expect(resolveScheme('system', false)).toBe('light')
  expect(resolveScheme('light', true)).toBe('light')
  expect(resolveScheme('dark', false)).toBe('dark')
})

it('toCssVars 输出完整变量名并带 shape', () => {
  const vars = toCssVars(builtin, 'light')
  expect(vars['--dp-color-primary']).toBe('#0B57D0')
  expect(vars['--dp-radius-md']).toBe('14px')
})
```

```ts
it('主题 id 不存在时不改文件里的 id，只回落 default 并报警', () => {
  const seen: string[] = []
  const rt = createThemeRuntime({ builtin, custom: [], systemDark: () => false, root: fakeRoot(), onSchemeResolved: (s) => seen.push(s) })
  expect(rt.apply('gone', 'light')).toBe('light')
  expect(seen).toEqual(['light'])
})
```

```ts
it('收到广播后重新读设置并重画，两个窗口都靠这条路径', async () => {
  const root = fakeRoot()
  let mode: ColorMode = 'light'
  let fire: () => void = () => {}
  const rt = await initThemeBridge({
    load: async () => ({ ...DEFAULT_SETTINGS, general: { ...DEFAULT_SETTINGS.general, colorMode: mode } }),
    listen: async (cb) => { fire = cb; return () => {} },
    systemDark: () => false,
    root,
  })
  expect(root.style.getPropertyValue('--dp-color-primary')).toBe(builtin.schemes.light.colors.primary)
  mode = 'dark'
  fire()
  await Promise.resolve()
  expect(root.dataset.scheme).toBe('dark')
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm vitest run src/theme/compile.test.ts src/theme/runtime.test.ts`
Expected: FAIL，模块不存在

- [ ] **Step 3: 实现编译**

`compileTheme`：非对象 / 缺 `id` / `schemes` 不是对象 → 返回 `{ theme: builtin, warnings: ['主题文件不可用，已回落默认'] }`；`id === builtin.id` 视为非法。合法时深拷贝，逐 scheme 用内置同 scheme 的 `colors` 补齐缺失键，`shape` 同理（内置优先，自定义覆盖）；只补缺失，不做类型纠正（值一律按字符串处理，非字符串丢弃并 warning）。

`default.json` 直接搬 §8.7 的示例配色（`primary/on-primary/surface/...` 与三个圆角），保证 `tokens.css` 里现有 `--dp-color-*` 名都能被覆盖。

- [ ] **Step 4: 实现运行时并接进两个窗口**

`toCssVars` 把 `colors` 前缀成 `--dp-color-`、`shape` 前缀成 `--dp-`。`apply(themeId, mode)`：按 `custom → builtin` 找主题，找不到用 builtin 并 `warn`；`scheme = resolveScheme(mode, systemDark())`；逐项 `root.style.setProperty`；`root.dataset.scheme = scheme` 方便 CSS 里写 `[data-scheme='dark']` 特例。`dispose` 还原初始值。

`initThemeBridge`：`await load()` → `apply(settings.general.themeId, settings.general.colorMode)` → `listen` 回调里重新 `load()` 再 `apply`（设置页保存后广播 `dp://settings-changed`）。`src/main.ts` 在挂载前对所有窗口调 `initThemeBridge`；`listen` 参数用 `@tauri-apps/api/event` 的 `listen('dp://settings-changed')`。

- [ ] **Step 5: 跑测试确认通过**

Run: `pnpm test && npx vue-tsc --noEmit`
Expected: 全绿

- [ ] **Step 6: Commit**

```bash
git add src/theme src/main.ts src/styles/tokens.css
git commit -m "feat: compile and apply themes with dual schemes"
```

---

### Task 4: 通用分组（主题、明暗、关闭行为、语言）

**Files:**
- Create: `src/windows/settings/useSettings.ts`、`src/windows/settings/useSettings.test.ts`
- Create: `src/windows/settings/GeneralPane.vue`
- Modify: `src/windows/settings/SettingsPage.vue`
- Test: `src/windows/settings/useSettings.test.ts`

**Interfaces:**
- Consumes: `Settings`、`loadSettings`、`saveSettings`（Task 1）
- Produces:
  - `applyPatch(current: Settings, patch: SettingsPatch): Settings` —— 纯函数，数组替换、对象浅合并（`SettingsPatch` 见 Task 1）
  - `useSettings(deps?: { load?; save?; emit? }): { settings: Ref<Settings>; ready: Ref<boolean>; update(patch: SettingsPatch): Promise<void> }`
  - `update` 成功后 `emit('dp://settings-changed')`

- [ ] **Step 1: 写失败的测试**

```ts
it('update 立即写盘并广播，失败时回滚界面状态', async () => {
  const saved: Settings[] = []
  const emits: string[] = []
  const { settings, update } = useSettings({
    load: async () => DEFAULT_SETTINGS,
    save: async (s) => { saved.push(s) },
    emit: async (e) => { emits.push(e) },
  })
  await update({ general: { colorMode: 'dark' } })
  expect(settings.value.general.colorMode).toBe('dark')
  expect(saved.length).toBe(1)
  expect(emits).toEqual(['dp://settings-changed'])
})

it('写盘失败时把值改回去', async () => {
  const { settings, update } = useSettings({
    load: async () => DEFAULT_SETTINGS,
    save: async () => { throw new Error('disk full') },
    emit: async () => {},
  })
  await expect(update({ general: { colorMode: 'dark' } })).rejects.toThrow(/disk full/)
  expect(settings.value.general.colorMode).toBe('system')
})

it('关闭行为只能取 hide 或 quit', () => {
  expect(applyPatch(DEFAULT_SETTINGS, { general: { closePanel: 'quit' } }).general.closePanel).toBe('quit')
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm vitest run src/windows/settings/useSettings.test.ts`
Expected: FAIL，模块不存在

- [ ] **Step 3: 实现 `useSettings` 与通用分组**

`useSettings` 里 `settings = ref(DEFAULT_SETTINGS)`，`onMounted` 时 `load()` 填充并 `ready = true`；`update(patch)` 先记 `before = settings.value`，`next = applyPatch(before, patch)`，`settings.value = next`，`await save(next)` 失败则 `settings.value = before` 再抛出；成功后 `emit('dp://settings-changed')`。

`GeneralPane.vue`：主体一个 `<select>`（主题，选项来自 `builtin + custom`）、三个单选项（明暗）、两个单选项（关闭面板：隐藏 / 退出）、语言下拉只有"简体中文"且 `disabled`（英文未翻译，置灰并在下面一行说明）。每项 `@change` 调 `update`。

关闭行为生效点在 Rust：`src-tauri/src/lib.rs` 的关闭拦截读 `settings.json` 的 `general.closePanel`，`quit` 时 `app.exit(0)`，否则 `hide()`，读失败按 `hide`。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test && npx vue-tsc --noEmit && cd src-tauri && cargo build`
Expected: 全绿

- [ ] **Step 5: 手动确认即时生效**

Run: `pnpm tauri dev`，改明暗与主题
Expected: 面板与宠物窗口同时变色，不重启；`settings.json` 里值已更新

- [ ] **Step 6: Commit**

```bash
git add src/windows/settings src-tauri/src/lib.rs
git commit -m "feat: add general settings pane with instant apply"
```

---

### Task 5: 插件分组（列表、启停、重载、卸载、安装）

**Files:**
- Create: `src-tauri/src/plugin_admin.rs`
- Modify: `src-tauri/src/lib.rs`
- Create: `src/services/plugin-admin.ts`、`src/services/plugin-admin.test.ts`
- Create: `src/windows/settings/PluginsPane.vue`
- Modify: `src/services/plugin-registry.ts`（`loadPluginCatalog` 接受 `disabled: string[]` 过滤）
- Modify: `src/services/plugin-runtime.ts`（`resetPluginActivation` 已有，直接复用）
- Test: `src-tauri/src/plugin_admin.rs` 内 `mod tests`、`src/services/plugin-admin.test.ts`

**Interfaces:**
- Consumes: `Settings.plugins.disabled`（Task 1）、`ScannedPlugin`（现有）、`resetPluginActivation`（现有）
- Produces（Rust）:
  - `pub fn is_inside(parent: &Path, child: &Path) -> bool`
  - `plugin_uninstall(app, plugin_id: String) -> Result<(), String>` —— 删 `plugins/<id>` 与 `plugin-data/<id>`，两个都不存在也算成功
  - `pub fn install_from(package_dir: &Path, plugins_root: &Path) -> Result<String, String>` —— 校验 `manifest.json` 的 id 合法、目标不存在，递归复制到 `plugins_root/<id>`，返回 id（纯逻辑，可测）
  - `plugin_install(app) -> Result<String, String>` —— 弹目录选择框，选中后调 `install_from`；用户取消返回 `Err("已取消")`，前端按"什么都没发生"处理
- Produces（前端）:
  - `listPlugins(models: ScannedPlugin[], disabled: string[]): InstalledPlugin[]`
  - `interface InstalledPlugin { id: string; name: string; version: string; cardCount: number; enabled: boolean; error: string | null }`
  - `togglePlugin(current: Settings, pluginId: string, enabled: boolean): Settings`（纯函数，返回新 Settings）
  - `uninstallPlugin(pluginId: string, deps?: { invokeFn?: Invoker; onRemoved?: (pluginId: string) => void | Promise<void> }): Promise<void>` —— 调 `plugin_uninstall` 后触发 `onRemoved`，由设置页负责把该 id 从 `disabled` 里清掉
  - `installPlugin(deps?: { invokeFn?: Invoker }): Promise<string>` —— 调 `plugin_install`（对话框在 Rust 侧弹）

- [ ] **Step 1: 写失败的测试**

```rust
#[test]
fn is_inside_rejects_sibling_prefix() {
    assert!(is_inside(Path::new("/a/plugins"), Path::new("/a/plugins/p")));
    assert!(!is_inside(Path::new("/a/plugins"), Path::new("/a/plugins-other/p")));
    assert!(!is_inside(Path::new("/a/plugins"), Path::new("/a")));
}
```

```ts
it('禁用列表驱动 enabled，坏插件仍列出并带错误', () => {
  const list = listPlugins([
    { dir: '/p/a', manifest: { id: 'a', name: 'A', version: '1.0.0', contributes: { cards: [{ id: 'c', title: 'C', sizes: [] }] } }, warnings: [], error: null },
    { dir: '/p/b', manifest: null, warnings: [], error: '缺 manifest' },
  ], ['a'])
  expect(list[0]).toMatchObject({ id: 'a', enabled: false, cardCount: 1 })
  expect(list[1]).toMatchObject({ id: 'b', enabled: true, error: '缺 manifest' })
})

it('togglePlugin 不修改原对象，重复禁用不重复添加', () => {
  const next = togglePlugin(DEFAULT_SETTINGS, 'p', false)
  const again = togglePlugin(next, 'p', false)
  expect(DEFAULT_SETTINGS.plugins.disabled).toEqual([])
  expect(again.plugins.disabled).toEqual(['p'])
})

it('卸载成功后通知调用方清掉禁用记录', async () => {
  const removed: string[] = []
  await uninstallPlugin('p', { invokeFn: async () => null, onRemoved: (id) => { removed.push(id) } })
  expect(removed).toEqual(['p'])
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `cd src-tauri && cargo test plugin_admin::` 与 `pnpm vitest run src/services/plugin-admin.test.ts`
Expected: 均 FAIL（模块不存在）

- [ ] **Step 3: 实现**

Rust：`plugin_uninstall` 先 `is_inside` 校验再 `remove_dir_all`，`plugin-data/<id>` 不存在时忽略。`install_from` 的 `package_dir` 必须含 `manifest.json`，`id` 通过 `is_safe_token` 且不等于任何内置插件 id；复制用递归函数（跳过 `node_modules` 与 `.git`），目标已存在则报错"同名插件已安装"。**不做 zip 解包**（`.petplugin` 打包留到发布计划），设置页只接受目录，按钮文案写"从目录安装"；目录选择框在 `plugin_install` 里用 `blocking_pick_folder` 弹，用户取消返回 `Err("已取消")`，前端 `catch` 后什么都不做。

前端：`listPlugins` 对 `manifest === null` 用目录名当 id；`uninstallPlugin` 只负责调命令与触发 `onRemoved`，`PluginsPane.vue` 在 `onRemoved` 里用 `togglePlugin(settings, id, true)` 清禁用记录再 `update` 广播。

`PluginsPane.vue`：每行显示名称 / 版本 / 卡片数 / 状态（启用、已禁用、加载失败 + 错误文本截断到 120 字），操作按钮"禁用/启用"（写 settings）、"重新加载"（`resetPluginActivation` + 重新 `loadPluginCatalog`）、"卸载"（二次确认，确认框文案带插件名）。

- [ ] **Step 4: 跑测试确认通过**

Run: `cd src-tauri && cargo test plugin_admin:: && cargo build` 与 `pnpm test && npx vue-tsc --noEmit`
Expected: 全绿

- [ ] **Step 5: 手动确认卸载正在使用的插件**

Run: `pnpm tauri dev`，添加 hello 卡片后卸载该插件
Expected: 卡片变失败占位并提示"插件已卸载"，布局里不再出现该插件卡片（下次扫描即消失），应用不崩

- [ ] **Step 6: Commit**

```bash
git add src-tauri/src/plugin_admin.rs src-tauri/src/lib.rs src/services/plugin-admin.ts src/services/plugin-admin.test.ts src/services/plugin-registry.ts src/services/plugin-runtime.ts src/windows/settings/PluginsPane.vue
git commit -m "feat: manage plugins from settings"
```

---

### Task 6: 宠物 / 功能面板 / 关于分组

**Files:**
- Create: `src/windows/settings/PetPane.vue`、`src/windows/settings/PanelPane.vue`、`src/windows/settings/AboutPane.vue`
- Create: `src/lib/pet-settings.ts`、`src/lib/pet-settings.test.ts`
- Modify: `src/windows/settings/SettingsPage.vue`
- Modify: `src/windows/PetWindow.vue`（缩放、置顶、点击穿透）
- Modify: `src/components/CardFrame.vue`（透明度与标题栏开关读 CSS 变量）
- Modify: `src-tauri/capabilities/default.json`（`opener:allow-open-path`、`core:app:default`）
- Modify: `src-tauri/tauri.conf.json`（`bundle.shortDescription` / `copyright` 供关于页读取）

**Interfaces:**
- Consumes: `useSettings`（Task 4）、`set_pet_click_through`（已有命令）、`saveLayout(file: LayoutFile)`（现有，`LayoutFile = { version, items, windows }`）
- Produces:
  - `PetPane` 字段：`scale`（0.5–2，步进 0.1，输入框 clamp）、`alwaysOnTop`、`clickThrough`（置灰条件：`!clickThroughSupported`）、`idleRotateMs`（两个数字输入，存盘前过 `clampIdleRange`）
  - `clampIdleRange(range: [number, number]): [number, number]` —— 交换倒置、下限 1000ms、上限 60000ms（放 `src/lib/pet-settings.ts`）
  - `PanelPane` 字段：`cardOpacity`（0.3–1）、`showCardTitle`、`重置布局` 按钮（`saveLayout({ version: 1, items: [], windows: {} })` 后调 `loadLayout()` 刷新）
  - `AboutPane`：版本号（`getVersion()`）、许可（固定文案 "MIT"）、"打开日志目录"（`openPath(appDataLogsDir)`）

- [ ] **Step 1: 写失败的测试**

```ts
it('clampIdleRange 交换倒置并夹到 1s–60s', () => {
  expect(clampIdleRange([15000, 8000])).toEqual([8000, 15000])
  expect(clampIdleRange([10, 90000])).toEqual([1000, 60000])
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm vitest run src/lib/pet-settings.test.ts`
Expected: FAIL，模块不存在

- [ ] **Step 3: 实现三个分组**

宠物窗口消费设置：`scale` 写到 `#app` 的 `style.transform = scale(s)` 与窗口尺寸（`getCurrentWindow().setSize`，以基准 160×160 乘 scale），`alwaysOnTop` 用 `setAlwaysOnTop`，`clickThrough` 调现有 `set_pet_click_through`；三项都在 `listen('dp://settings-changed')` 后重新读一次设置再应用。`clickThroughSupported` 由 `set_pet_click_through` 的返回值决定（首次应用时若返回 `Err`，开关置灰并显示"当前平台不支持"）。

`CardFrame.vue` 读 `--dp-card-opacity`（默认 1）与 `--dp-card-show-title`（默认 1），由面板窗口在应用设置时写到 `document.documentElement`。

关于页日志目录：`await appDataDir()` + `/logs`，`openPath` 前先确认目录存在（不存在就 `mkdir` 由 Rust 侧 `ensure_log_dir` 命令完成——新增到 `plugin_admin.rs` 旁边的一个小命令，别塞进设置模块）。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm test && npx vue-tsc --noEmit && cd src-tauri && cargo build`
Expected: 全绿

- [ ] **Step 5: 手动确认**

Run: `pnpm tauri dev`
Expected: 缩放 0.5×–2× 立即生效且重启后保持；置顶开关关掉后宠物不再压在其他窗口上；重置布局后网格清空；关于页版本号与 `package.json` 一致，点"打开日志目录"能打开

- [ ] **Step 6: Commit**

```bash
git add src/windows/settings src/windows/PetWindow.vue src/components/CardFrame.vue src-tauri/capabilities/default.json src-tauri/tauri.conf.json src-tauri/src
git commit -m "feat: add pet, panel and about settings panes"
```
