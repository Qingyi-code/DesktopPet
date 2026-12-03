# 托盘、单实例与退出语义实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让应用能被正常关闭与再次唤起——托盘四个固定项、单实例、退出语义。现在面板点 `×` 只是 `hide()`，隐藏之后没有任何退出入口，这是当前最硬的功能洞。

**Architecture:** 全部在 Rust 侧。菜单项 id 与动作之间的映射是纯函数（可测），托盘与单实例是它的薄壳。前端不改，只新增一个 `hide_pet` 之类的窗口命令由托盘复用。

**Tech Stack:** Tauri 2.x（`tray-icon` feature、`tauri::menu`、`tauri-plugin-single-instance`）。

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-pet-design.md` §8.1（关闭行为、面板隐藏不销毁）、§8.4.1（托盘保持四个固定项）

## Global Constraints

- 面板关闭按钮 = `hide()`，**不销毁**；真正退出只走托盘（宠物右键菜单随后续里程碑补）。
- 托盘固定四项：**显示面板 / 隐藏宠物 / 设置 / 退出**；顺序与文案不得改（§8.4.1）。
- 单实例：第二次启动不新开进程，改为显示并聚焦已有面板。
- 托盘菜单文案为简体中文，与面板界面一致。
- `tauri-plugin-single-instance` 必须**第一个**注册，否则首实例还没接管时窗口已经建出来了。

## Review Focus

- **托盘是唯一退出入口时，托盘创建失败** → 用户再也关不掉应用；创建失败必须回退到「关闭面板即退出」并在日志里喊一声，不能静默。
- **第二次启动发生在面板已隐藏时** → 必须 `show()` 再 `setFocus()`，只 focus 一个 `visible: false` 的窗口等于什么都没发生。
- **macOS 上关掉所有窗口后应用是否退出** → Tauri 默认行为与用户预期不同，需明确 `RunEvent::ExitRequested` 的取舍并在计划里钉死。
- **托盘点击菜单项时面板窗口可能已被销毁**（不是隐藏）→ `get_webview_window` 返回 `None`，不能 panic。
- **单实例插件与 `macos-private-api` 同时开启** → 依赖顺序错误会导致启动即崩，必须按文档要求先注册。

---

### Task 1: 菜单动作的纯映射

**Files:**
- Create: `src-tauri/src/lifecycle.rs`
- Modify: `src-tauri/src/lib.rs`（加 `mod lifecycle;`）

**Interfaces:**
- Produces:
  - `pub enum MenuAction { ShowPanel, TogglePet, OpenSettings, Quit }`
  - `pub fn menu_action(id: &str) -> Option<MenuAction>`
  - `pub const MENU_SHOW_PANEL: &str = "show_panel"` 等四个 id 常量
  - `pub fn menu_labels() -> [(&'static str, &'static str); 4]`（id, 中文文案，供托盘与测试共用）

- [ ] **Step 1: 写测试**

```rust
#[test]
fn every_menu_id_maps_to_an_action() {
    assert_eq!(menu_action(MENU_SHOW_PANEL), Some(MenuAction::ShowPanel));
    assert_eq!(menu_action(MENU_TOGGLE_PET), Some(MenuAction::TogglePet));
    assert_eq!(menu_action(MENU_SETTINGS), Some(MenuAction::OpenSettings));
    assert_eq!(menu_action(MENU_QUIT), Some(MenuAction::Quit));
}

#[test]
fn unknown_menu_id_is_ignored() {
    assert_eq!(menu_action("nope"), None);
}

#[test]
fn trays_four_items_are_stable() {
    let labels: Vec<&str> = menu_labels().iter().map(|(_, label)| *label).collect();
    assert_eq!(labels, vec!["显示面板", "隐藏宠物", "设置", "退出"]);
}
```

- [ ] **Step 2: 运行，确认失败**

Run: `cd src-tauri && cargo test lifecycle::`
Expected: 编译失败，模块不存在。

- [ ] **Step 3: 实现**

`MenuAction` 派生 `PartialEq, Eq, Debug, Clone, Copy`。`menu_action` 用 `match` 而不是查表——多一个 id 时编译期不会提醒，但 `match` 至少读起来是一处真相。

- [ ] **Step 4: 运行，确认通过**

Run: `cd src-tauri && cargo test lifecycle::`
Expected: 3 passed。

- [ ] **Step 5: 提交**

```bash
git add src-tauri/src/lifecycle.rs src-tauri/src/lib.rs
git commit -m "feat: add pure menu action mapping"
```

---

### Task 2: 托盘与退出语义

**Files:**
- Modify: `src-tauri/Cargo.toml`（`tauri` 加 `tray-icon` feature）
- Modify: `src-tauri/src/lib.rs`
- Modify: `src-tauri/src/lifecycle.rs`（托盘构建与窗口动作）

**Interfaces:**
- Consumes: Task 1 的 `menu_action` / `menu_labels` / id 常量。
- Produces:
  - `pub fn build_tray(app: &AppHandle) -> tauri::Result<()>`
  - `pub fn show_panel(app: &AppHandle)` / `pub fn toggle_pet(app: &AppHandle)` / `pub fn quit(app: &AppHandle)`
  - `#[tauri::command] pub fn show_settings(app: AppHandle)`（面板已存在则显示并聚焦，设置页由后续里程碑接）

- [ ] **Step 1: 开 feature 并实现托盘**

`Cargo.toml`：`tauri = { version = "2", features = ["macos-private-api", "tray-icon"] }`。

`build_tray` 用 `Menu::with_items` + `TrayIconBuilder`，图标取 `app.default_window_icon()`；`on_menu_event` 里 `menu_action(id)` 分发。**不要**在事件里 `unwrap()`：窗口可能已被销毁。

- [ ] **Step 2: 退出语义**

`quit` 调 `app.exit(0)`。同时在 `run()` 的 `RunEvent::ExitRequested` 里**不**拦截——默认行为是关掉最后一个窗口就退出，与「面板隐藏不销毁」并不冲突（隐藏不是关闭）。

托盘创建失败（`build_tray` 返回 `Err`）时：写 `eprintln!`，并把关闭按钮语义降级为退出——通过一个 `OnceLock<bool>` 记录「没有托盘」，由后续 `close_panel` 命令读取。

- [ ] **Step 3: 在 `run()` 里接线**

```rust
tauri::Builder::default()
    .plugin(tauri_plugin_single_instance::init(...))  // Task 3 补
    .setup(|app| { lifecycle::build_tray(app.handle())?; Ok(()) })
```

- [ ] **Step 4: 验证**

Run: `cd src-tauri && cargo build 2>&1 | tail -5`
Expected: 编译通过，无 warning 关于未使用函数。

- [ ] **Step 5: 手动验收（不可自动化）**

Run: `pnpm tauri dev`

1. 菜单栏出现托盘图标，点开有四项且文案正确。
2. 「显示面板」在面板隐藏时能把它调出来；已显示时只聚焦。
3. 「隐藏宠物」让宠物窗口消失，再点一次回来。
4. 「退出」结束进程，托盘图标一起消失。
5. 面板点 `×` 后进程仍在（这是设计），能从托盘退出。

- [ ] **Step 6: 提交**

```bash
git add src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/src/lib.rs src-tauri/src/lifecycle.rs
git commit -m "feat: add tray menu and exit semantics"
```

---

### Task 3: 单实例

**Files:**
- Modify: `src-tauri/Cargo.toml`
- Modify: `src-tauri/src/lib.rs`

**Interfaces:**
- Consumes: Task 2 的 `show_panel`。
- Produces: 无新 API；行为约定是「第二次启动 → 显示并聚焦已有面板」。

- [ ] **Step 1: 加依赖并注册**

```bash
cd src-tauri && cargo add tauri-plugin-single-instance
```

`run()` 里必须**第一个** `.plugin(...)`：

```rust
.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
    lifecycle::show_panel(app);
}))
```

- [ ] **Step 2: 验证编译**

Run: `cd src-tauri && cargo build 2>&1 | tail -5`
Expected: 通过。

- [ ] **Step 3: 手动验收**

1. 应用已启动且面板隐藏时，再次运行可执行文件 → 面板弹出并聚焦，进程数仍为 1。
2. 在 macOS 上从 Finder 双击图标重复启动，行为一致。

- [ ] **Step 4: 提交**

```bash
git add src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/src/lib.rs
git commit -m "feat: single instance focuses existing panel"
```

---

### Task 4: 文档对齐

**Files:**
- Modify: `docs/superpowers/specs/2026-12-03-desktop-pet-design.md`
- Modify: `docs/superpowers/plans/2026-12-03-m4b-card-windows.md`（追加一句「宠物右键菜单未做」）

- [ ] **Step 1: 在 spec §8.1 补托盘失败回退**

写明：托盘创建失败时关闭按钮降级为退出，避免用户被锁在没有出口的状态里。

- [ ] **Step 2: 在 spec 的里程碑段标注完成状态**

M1/M3/M4 标 ✅，M2/M5 标未完成——文档里现在看不出一件事做没做，这是「与文档对齐」最容易漏的一半。

- [ ] **Step 3: 提交**

```bash
git add docs/superpowers/specs/2026-12-03-desktop-pet-design.md docs/superpowers/plans/2026-12-03-m4b-card-windows.md
git commit -m "docs: record tray fallback and milestone status"
```

---

## 完成后应达到的状态

- 托盘四项可用，是唯一的正常退出入口。
- 单实例生效，重复启动聚焦已有面板。
- 面板 `×` 仍是隐藏，进程存活。
- spec 里能一眼看出哪些里程碑已完成。
