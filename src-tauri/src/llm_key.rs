use serde_json::Value;
use std::collections::BTreeMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::Manager;

/// Key 单独一个文件：设置文件会被整份读进每个窗口，密钥不能跟着走
pub fn keys_path(root: &Path) -> PathBuf {
    root.join("llm-keys.json")
}

/// 旧版单 Key 文件，只给 `default` 模型兜底
pub fn legacy_key_path(root: &Path) -> PathBuf {
    root.join("llm-key.json")
}

fn read_keys(root: &Path) -> BTreeMap<String, String> {
    let Ok(text) = fs::read_to_string(keys_path(root)) else {
        return BTreeMap::new();
    };
    let Ok(Value::Object(map)) = serde_json::from_str::<Value>(&text) else {
        return BTreeMap::new();
    };
    map.into_iter()
        .filter_map(|(id, value)| {
            let key = value.as_str()?.trim();
            if key.is_empty() {
                return None;
            }
            Some((id, key.to_string()))
        })
        .collect()
}

fn remove_file_if_exists(path: &Path) -> Result<(), String> {
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(err) => Err(err.to_string()),
    }
}

fn write_keys(root: &Path, keys: &BTreeMap<String, String>) -> Result<(), String> {
    let path = keys_path(root);
    // 表空了就把文件删掉：留一个 `{}` 让人以为还有配置
    if keys.is_empty() {
        return remove_file_if_exists(&path);
    }
    fs::create_dir_all(root).map_err(|err| err.to_string())?;
    let tmp = path.with_extension("json.tmp");
    let json = serde_json::to_vec_pretty(keys).map_err(|err| err.to_string())?;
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

fn read_legacy_key(root: &Path) -> Option<String> {
    let text = fs::read_to_string(legacy_key_path(root)).ok()?;
    let value: Value = serde_json::from_str(&text).ok()?;
    let key = value.get("apiKey")?.as_str()?.trim();
    if key.is_empty() {
        return None;
    }
    Some(key.to_string())
}

pub fn read_api_key(root: &Path, model_id: &str) -> Option<String> {
    if let Some(key) = read_keys(root).get(model_id) {
        return Some(key.clone());
    }
    if model_id != "default" {
        return None;
    }
    read_legacy_key(root)
}

pub fn write_api_key(root: &Path, model_id: &str, key: &str) -> Result<(), String> {
    let mut keys = read_keys(root);
    keys.insert(model_id.to_string(), key.to_string());
    write_keys(root, &keys)?;
    if model_id == "default" {
        remove_file_if_exists(&legacy_key_path(root))?;
    }
    Ok(())
}

pub fn clear_api_key(root: &Path, model_id: &str) -> Result<(), String> {
    let mut keys = read_keys(root);
    if keys.remove(model_id).is_some() {
        write_keys(root, &keys)?;
    }
    if model_id == "default" {
        remove_file_if_exists(&legacy_key_path(root))?;
    }
    Ok(())
}

fn app_data(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|err| err.to_string())
}

#[tauri::command]
pub fn llm_set_key(app: tauri::AppHandle, model_id: String, key: String) -> Result<(), String> {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return Err("API Key 不能为空".to_string());
    }
    write_api_key(&app_data(&app)?, &model_id, trimmed)
}

#[tauri::command]
pub fn llm_key_status(app: tauri::AppHandle, model_id: String) -> Result<bool, String> {
    Ok(read_api_key(&app_data(&app)?, &model_id).is_some())
}

#[tauri::command]
pub fn llm_clear_key(app: tauri::AppHandle, model_id: String) -> Result<(), String> {
    clear_api_key(&app_data(&app)?, &model_id)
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
        write_api_key(&dir, "default", "sk-test").unwrap();
        assert_eq!(read_api_key(&dir, "default").as_deref(), Some("sk-test"));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(keys_path(&dir)).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o600);
        }
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn keys_are_isolated_per_model() {
        let dir = temp_dir("isolated");
        write_api_key(&dir, "a", "ka").unwrap();
        write_api_key(&dir, "b", "kb").unwrap();
        assert_eq!(read_api_key(&dir, "a").as_deref(), Some("ka"));
        assert_eq!(read_api_key(&dir, "b").as_deref(), Some("kb"));
        clear_api_key(&dir, "a").unwrap();
        assert_eq!(read_api_key(&dir, "a"), None);
        assert_eq!(read_api_key(&dir, "b").as_deref(), Some("kb"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn legacy_key_is_the_default_fallback() {
        let dir = temp_dir("legacy");
        fs::write(legacy_key_path(&dir), r#"{"apiKey":"old"}"#).unwrap();
        assert_eq!(read_api_key(&dir, "default").as_deref(), Some("old"));
        assert_eq!(read_api_key(&dir, "other"), None);
        write_api_key(&dir, "default", "new").unwrap();
        assert_eq!(read_api_key(&dir, "default").as_deref(), Some("new"));
        assert!(!legacy_key_path(&dir).exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn keys_file_is_owner_only() {
        let dir = temp_dir("mode");
        write_api_key(&dir, "a", "ka").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(keys_path(&dir)).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o600);
        }
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn missing_file_reads_as_none() {
        let dir = temp_dir("missing");
        assert_eq!(read_api_key(&dir, "default"), None);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn clearing_removes_the_file() {
        let dir = temp_dir("clear");
        write_api_key(&dir, "default", "sk-test").unwrap();
        clear_api_key(&dir, "default").unwrap();
        assert!(!keys_path(&dir).exists());
        assert!(!legacy_key_path(&dir).exists());
        assert_eq!(read_api_key(&dir, "default"), None);
        let _ = fs::remove_dir_all(&dir);
    }
}
