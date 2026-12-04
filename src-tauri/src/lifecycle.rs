use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager};

/// 托盘是否建起来了。建不起来时关闭按钮必须降级为退出，否则用户被锁在没出口的状态里
static TRAY_OK: AtomicBool = AtomicBool::new(false);

/// 托盘菜单的动作。id ↔ 动作的映射是纯函数，托盘只是它的薄壳。
#[derive(PartialEq, Eq, Debug, Clone, Copy)]
pub enum MenuAction {
    ShowPanel,
    TogglePet,
    OpenSettings,
    Quit,
}

pub const MENU_SHOW_PANEL: &str = "show_panel";
pub const MENU_TOGGLE_PET: &str = "toggle_pet";
pub const MENU_SETTINGS: &str = "open_settings";
pub const MENU_QUIT: &str = "quit";

/// 托盘固定四项（§8.4.1）。顺序与文案是契约，测试会钉住。
pub fn menu_labels() -> [(&'static str, &'static str); 4] {
    [
        (MENU_SHOW_PANEL, "显示面板"),
        (MENU_TOGGLE_PET, "隐藏宠物"),
        (MENU_SETTINGS, "设置"),
        (MENU_QUIT, "退出"),
    ]
}

pub fn menu_action(id: &str) -> Option<MenuAction> {
    match id {
        MENU_SHOW_PANEL => Some(MenuAction::ShowPanel),
        MENU_TOGGLE_PET => Some(MenuAction::TogglePet),
        MENU_SETTINGS => Some(MenuAction::OpenSettings),
        MENU_QUIT => Some(MenuAction::Quit),
        _ => None,
    }
}

pub fn has_tray() -> bool {
    TRAY_OK.load(Ordering::Relaxed)
}

/// 显示并聚焦面板。窗口可能已被销毁而不是隐藏，所以不能 unwrap。
pub fn show_panel(app: &AppHandle) {
    let Some(panel) = app.get_webview_window("panel") else {
        return;
    };
    // 只看 set_focus 不够：隐藏的窗口聚焦了也看不见
    let _ = panel.show();
    let _ = panel.set_focus();
}

pub fn toggle_pet(app: &AppHandle) {
    let Some(pet) = app.get_webview_window("pet") else {
        return;
    };
    if pet.is_visible().unwrap_or(false) {
        let _ = pet.hide();
    } else {
        let _ = pet.show();
    }
}

/// 设置页住在面板窗口里，先把面板叫出来，再让前端切到 #/settings
pub fn open_settings(app: &AppHandle) {
    show_panel(app);
    if let Some(panel) = app.get_webview_window("panel") {
        let _ = panel.emit("dp://open-settings", ());
    }
}

pub fn quit(app: &AppHandle) {
    app.exit(0);
}

pub fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let labels = menu_labels();
    let show = MenuItem::with_id(app, labels[0].0, labels[0].1, true, None::<&str>)?;
    let pet = MenuItem::with_id(app, labels[1].0, labels[1].1, true, None::<&str>)?;
    let settings = MenuItem::with_id(app, labels[2].0, labels[2].1, true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, labels[3].0, labels[3].1, true, None::<&str>)?;
    let sep_top = PredefinedMenuItem::separator(app)?;
    let sep_bottom = PredefinedMenuItem::separator(app)?;

    let menu = Menu::with_items(
        app,
        &[&show, &pet, &sep_top, &settings, &sep_bottom, &quit_item],
    )?;

    let mut builder = TrayIconBuilder::with_id("dp-tray")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match menu_action(event.id().as_ref()) {
            Some(MenuAction::ShowPanel) => show_panel(app),
            Some(MenuAction::TogglePet) => toggle_pet(app),
            Some(MenuAction::OpenSettings) => open_settings(app),
            Some(MenuAction::Quit) => quit(app),
            None => {}
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    TRAY_OK.store(true, Ordering::Relaxed);
    Ok(())
}

/// 关闭面板 = 隐藏还是退出（§8.6「关闭面板时的行为」）。
/// 没托盘时一律退出：否则用户既看不到面板也没有退出入口。
pub fn should_quit_on_close(has_tray: bool, close_behavior: Option<&str>) -> bool {
    if !has_tray {
        return true;
    }
    matches!(close_behavior, Some("quit"))
}

fn close_behavior_setting(app: &AppHandle) -> Option<String> {
    let value = crate::settings::load_settings(app.clone()).ok()?;
    value
        .get("general")
        .and_then(|general| general.get("closePanel"))
        .and_then(|behavior| behavior.as_str())
        .map(|behavior| behavior.to_string())
}

/// 面板的"关闭"按钮（§8.1 + §8.6）：按设置隐藏或退出。
#[tauri::command]
pub fn close_panel(app: AppHandle) {
    let behavior = close_behavior_setting(&app);

    if should_quit_on_close(has_tray(), behavior.as_deref()) {
        if behavior.is_none() {
            eprintln!("托盘不可用，关闭面板即退出应用");
        }
        app.exit(0);
        return;
    }

    if let Some(panel) = app.get_webview_window("panel") {
        let _ = panel.hide();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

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
    fn close_behaviour_respects_setting_and_tray() {
        assert!(!should_quit_on_close(true, Some("hide")));
        assert!(should_quit_on_close(true, Some("quit")));
        // 没托盘还坚持只隐藏，用户会被锁在一个没有出口的状态里
        assert!(should_quit_on_close(false, Some("hide")));
        // 读不到设置按隐藏：默认行为最保守
        assert!(!should_quit_on_close(true, None));
        assert!(!should_quit_on_close(true, Some("nonsense")));
    }

    #[test]
    fn trays_four_items_are_stable() {
        let labels: Vec<&str> = menu_labels().iter().map(|(_, label)| *label).collect();
        assert_eq!(labels, vec!["显示面板", "隐藏宠物", "设置", "退出"]);
    }
}
