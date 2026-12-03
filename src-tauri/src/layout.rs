use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

pub fn layout_path(root: &Path) -> PathBuf {
    root.join("layout.json")
}

fn resolve(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(layout_path(&dir))
}

#[tauri::command]
pub fn load_layout(app: AppHandle) -> Result<Option<String>, String> {
    let path = resolve(&app)?;
    match fs::read_to_string(&path) {
        Ok(contents) => Ok(Some(contents)),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(err) => Err(err.to_string()),
    }
}

/// 把损坏的布局文件改名保留下来，避免被随后的空布局覆盖掉。
#[tauri::command]
pub fn backup_layout(app: AppHandle) -> Result<(), String> {
    let path = resolve(&app)?;
    if !path.exists() {
        return Ok(());
    }
    let bad = path.with_extension("json.bad");
    fs::rename(&path, &bad).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_layout(app: AppHandle, json: String) -> Result<(), String> {
    let path = resolve(&app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let tmp = path.with_extension("json.tmp");
    {
        let mut file = fs::File::create(&tmp).map_err(|e| e.to_string())?;
        file.write_all(json.as_bytes()).map_err(|e| e.to_string())?;
        file.sync_all().map_err(|e| e.to_string())?;
    }
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn layout_path_is_under_root() {
        let root = Path::new("/tmp/dp-test");
        assert_eq!(layout_path(root), PathBuf::from("/tmp/dp-test/layout.json"));
    }
}
