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
    fn trays_four_items_are_stable() {
        let labels: Vec<&str> = menu_labels().iter().map(|(_, label)| *label).collect();
        assert_eq!(labels, vec!["显示面板", "隐藏宠物", "设置", "退出"]);
    }
}
