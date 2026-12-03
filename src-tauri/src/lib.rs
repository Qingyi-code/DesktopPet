mod click_through;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            click_through::set_pet_click_through
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
