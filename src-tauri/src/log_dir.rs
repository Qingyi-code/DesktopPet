use std::fs;
use std::path::{Path, PathBuf};
use tauri::Manager;

/// 日志目录与设置同在 `<appData>` 下，空目录也要能打开（§8.6 关于分组）
pub fn log_dir(root: &Path) -> PathBuf {
    root.join("logs")
}

#[tauri::command]
pub fn open_log_dir(app: tauri::AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;

    let root = app.path().app_data_dir().map_err(|err| err.to_string())?;
    let logs = log_dir(&root);
    fs::create_dir_all(&logs).map_err(|err| err.to_string())?;
    app.opener()
        .open_path(logs.to_string_lossy().to_string(), None::<&str>)
        .map_err(|err| err.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn log_dir_sits_under_app_data() {
        assert_eq!(
            log_dir(Path::new("/tmp/app")),
            PathBuf::from("/tmp/app/logs")
        );
    }
}
