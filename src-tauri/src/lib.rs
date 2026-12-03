mod click_through;
mod layout;
mod lifecycle;
mod plugins;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            click_through::set_pet_click_through,
            layout::load_layout,
            layout::backup_layout,
            layout::save_layout,
            plugins::list_plugins,
            plugins::read_plugin_source,
            lifecycle::close_panel
        ])
        .setup(|app| {
            // 托盘建不起来不能让启动失败：降级为"关闭面板即退出"，并留下原因
            if let Err(err) = lifecycle::build_tray(app.handle()) {
                eprintln!("托盘创建失败，关闭面板将直接退出应用: {err}");
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
