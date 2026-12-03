use tauri::WebviewWindow;

#[tauri::command]
pub fn set_pet_click_through(window: WebviewWindow, enabled: bool) -> tauri::Result<()> {
    window.set_ignore_cursor_events(enabled)
}
