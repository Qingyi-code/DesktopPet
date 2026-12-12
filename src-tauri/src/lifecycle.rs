use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};

/// 物理像素矩形。面板外框与工作区坐标都是物理像素，摆位全程不换算成逻辑像素。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: u32,
    pub h: u32,
}

pub const SETTINGS_GAP: i32 = 12;

/// 设置窗摆位：右侧 → 左侧 → 两侧都不够就钳到空闲更大那侧的工作区边缘。
/// 允许压住面板一半——另一半仍可见，改主题/列数时还能实时预览。
pub fn place_beside(panel: Rect, size: (u32, u32), work: Rect, gap: i32) -> (i32, i32) {
    let (w, h) = (size.0 as i32, size.1 as i32);
    let work_right = work.x + work.w as i32;
    let work_bottom = work.y + work.h as i32;
    let panel_right = panel.x + panel.w as i32;
    let y = panel.y.clamp(work.y, (work_bottom - h).max(work.y));

    let right = panel_right + gap;
    if right + w <= work_right {
        return (right, y);
    }

    let left = panel.x - gap - w;
    if left >= work.x {
        return (left, y);
    }

    let right_free = work_right - panel_right;
    let left_free = panel.x - work.x;
    let x = if right_free >= left_free {
        work_right - w
    } else {
        work.x
    };
    (x.max(work.x), y)
}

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

const SETTINGS_LABEL: &str = "settings";
const SETTINGS_WIDTH: f64 = 720.0;
const SETTINGS_HEIGHT: f64 = 640.0;
const SETTINGS_MIN_WIDTH: f64 = 600.0;
const SETTINGS_MIN_HEIGHT: f64 = 520.0;

/// 面板外框与工作区都是物理像素；设置窗尺寸是逻辑像素，先按面板缩放换算再摆位。
fn settings_position(app: &AppHandle) -> Option<(i32, i32)> {
    let panel = app.get_webview_window("panel")?;
    let position = panel.outer_position().ok()?;
    let size = panel.outer_size().ok()?;
    let monitor = panel.current_monitor().ok().flatten()?;
    let work = monitor.work_area();
    let scale = panel.scale_factor().ok()?;

    Some(place_beside(
        Rect {
            x: position.x,
            y: position.y,
            w: size.width,
            h: size.height,
        },
        (
            (SETTINGS_WIDTH * scale).round() as u32,
            (SETTINGS_HEIGHT * scale).round() as u32,
        ),
        Rect {
            x: work.position.x,
            y: work.position.y,
            w: work.size.width,
            h: work.size.height,
        },
        SETTINGS_GAP,
    ))
}

/// 托盘与齿轮共用：打开或聚焦独立设置窗。关闭即销毁，下次重新建。
pub fn open_settings_window(app: &AppHandle) {
    show_panel(app);

    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }

    let created = WebviewWindowBuilder::new(app, SETTINGS_LABEL, WebviewUrl::App("index.html".into()))
        .title("设置")
        .inner_size(SETTINGS_WIDTH, SETTINGS_HEIGHT)
        .min_inner_size(SETTINGS_MIN_WIDTH, SETTINGS_MIN_HEIGHT)
        .decorations(false)
        // 圆角由前端的透明窗口 + CSS 裁出来（同面板窗口）
        .transparent(true)
        .resizable(true)
        .build();

    match created {
        Ok(window) => {
            // 建出来先按面板位置摆；拿不到显示器信息就交给系统默认位置
            if let Some((x, y)) = settings_position(app) {
                let _ = window.set_position(PhysicalPosition::new(x, y));
            }
        }
        Err(err) => eprintln!("创建设置窗口失败: {err}"),
    }
}

#[tauri::command]
pub fn open_settings(app: AppHandle) {
    open_settings_window(&app);
}

pub fn close_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        let _ = window.close();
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
            Some(MenuAction::OpenSettings) => open_settings_window(app),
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

    // 面板藏了，设置窗不能留成孤儿：它本来就是为了预览面板才开的
    close_settings(&app);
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

    fn rect(x: i32, y: i32, w: u32, h: u32) -> Rect {
        Rect { x, y, w, h }
    }

    #[test]
    fn settings_sits_right_of_panel_when_there_is_room() {
        let work = rect(0, 0, 2560, 1440);
        let panel = rect(270, 100, 900, 640);
        assert_eq!(place_beside(panel, (720, 640), work, 12), (1182, 100));
    }

    #[test]
    fn settings_moves_left_when_right_side_is_full() {
        let work = rect(0, 0, 2560, 1440);
        let panel = rect(1400, 100, 900, 640);
        assert_eq!(place_beside(panel, (720, 640), work, 12), (668, 100));
    }

    #[test]
    fn settings_pins_to_right_edge_when_neither_side_fits() {
        let work = rect(0, 0, 1440, 900);
        let panel = rect(270, 100, 900, 640);
        assert_eq!(place_beside(panel, (720, 640), work, 12), (720, 100));
    }

    #[test]
    fn settings_pins_to_the_roomier_side() {
        let work = rect(0, 0, 1440, 900);
        let panel = rect(540, 100, 900, 640);
        assert_eq!(place_beside(panel, (720, 640), work, 12), (0, 100));
    }

    #[test]
    fn settings_vertical_position_is_clamped_into_work_area() {
        let work = rect(0, 0, 2560, 900);
        let panel = rect(270, 700, 900, 640);
        assert_eq!(place_beside(panel, (720, 640), work, 12).1, 260);
    }

    #[test]
    fn oversized_settings_window_sticks_to_work_area_origin() {
        let work = rect(0, 0, 600, 500);
        let panel = rect(0, 0, 600, 500);
        assert_eq!(place_beside(panel, (720, 640), work, 12), (0, 0));
    }
}
