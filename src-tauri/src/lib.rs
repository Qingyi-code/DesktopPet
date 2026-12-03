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
            plugins::read_plugin_source
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
