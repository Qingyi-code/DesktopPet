use serde_json::Value;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::Manager;

/// Key 单独一个文件：设置文件会被整份读进每个窗口，密钥不能跟着走
pub fn key_path(root: &Path) -> PathBuf {
    root.join("llm-key.json")
}

pub fn read_api_key(root: &Path) -> Option<String> {
    let text = fs::read_to_string(key_path(root)).ok()?;
    let value: Value = serde_json::from_str(&text).ok()?;
    let key = value.get("apiKey")?.as_str()?.trim();
    if key.is_empty() {
        return None;
    }
    Some(key.to_string())
}

pub fn write_api_key(root: &Path, key: &str) -> Result<(), String> {
    fs::create_dir_all(root).map_err(|err| err.to_string())?;
    let path = key_path(root);
    let tmp = path.with_extension("json.tmp");
    let json = serde_json::to_vec_pretty(&serde_json::json!({ "apiKey": key }))
        .map_err(|err| err.to_string())?;
    {
        let mut file = fs::File::create(&tmp).map_err(|err| err.to_string())?;
        file.write_all(&json).map_err(|err| err.to_string())?;
        file.sync_all().map_err(|err| err.to_string())?;
    }
    // 先建文件再改权限：默认 umask 下新建的是 0644，读得到的人不该读得到它
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600))
            .map_err(|err| err.to_string())?;
    }
    fs::rename(&tmp, &path).map_err(|err| err.to_string())
}

pub fn clear_api_key(root: &Path) -> Result<(), String> {
    match fs::remove_file(key_path(root)) {
        Ok(()) => Ok(()),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(err) => Err(err.to_string()),
    }
}

fn app_data(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|err| err.to_string())
}

#[tauri::command]
pub fn llm_set_key(app: tauri::AppHandle, key: String) -> Result<(), String> {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return Err("API Key 不能为空".to_string());
    }
    write_api_key(&app_data(&app)?, trimmed)
}

#[tauri::command]
pub fn llm_key_status(app: tauri::AppHandle) -> Result<bool, String> {
    Ok(read_api_key(&app_data(&app)?).is_some())
}

#[tauri::command]
pub fn llm_clear_key(app: tauri::AppHandle) -> Result<(), String> {
    clear_api_key(&app_data(&app)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::path::PathBuf;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("dp-llm-key-{}-{tag}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn key_round_trips_and_is_owner_only() {
        let dir = temp_dir("roundtrip");
        write_api_key(&dir, "sk-test").unwrap();
        assert_eq!(read_api_key(&dir).as_deref(), Some("sk-test"));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(key_path(&dir)).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o600);
        }
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn missing_file_reads_as_none() {
        let dir = temp_dir("missing");
        assert_eq!(read_api_key(&dir), None);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn clearing_removes_the_file() {
        let dir = temp_dir("clear");
        write_api_key(&dir, "sk-test").unwrap();
        clear_api_key(&dir).unwrap();
        assert!(!key_path(&dir).exists());
        assert_eq!(read_api_key(&dir), None);
        let _ = fs::remove_dir_all(&dir);
    }
}
