use serde_json::{Map, Value};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::Manager;

/// 设置与布局同目录：`<appData>/settings.json`（§8.9）
pub fn settings_path(root: &Path) -> PathBuf {
    root.join("settings.json")
}

/// 只有 JSON 对象算可用；`"null"`、`[]`、坏 JSON 一律当损坏处理
pub fn is_usable(raw: &Value) -> bool {
    raw.is_object()
}

#[allow(dead_code)] // 合并规则的契约，默认值表在前端，Rust 只在单测里验证规则
fn merge_object(raw: &Map<String, Value>, defaults: &Map<String, Value>) -> Map<String, Value> {
    let mut merged = raw.clone();
    for (key, default_value) in defaults {
        match (merged.get(key), default_value) {
            (Some(Value::Object(child)), Value::Object(default_child)) => {
                merged.insert(
                    key.clone(),
                    Value::Object(merge_object(child, default_child)),
                );
            }
            (Some(_), _) => {}
            // 缺失才补默认值；数组与标量以文件里的为准
            (None, _) => {
                merged.insert(key.clone(), default_value.clone());
            }
        }
    }
    merged
}

/// 默认值只在缺失时补：文件里写了 `null` 是"用户/旧版本明确写的"，不覆盖
#[allow(dead_code)] // 同上：合并规则的契约
pub fn merge_defaults(raw: &Value, defaults: &Value) -> Value {
    match (raw.as_object(), defaults.as_object()) {
        (Some(raw_map), Some(default_map)) => Value::Object(merge_object(raw_map, default_map)),
        _ => raw.clone(),
    }
}

fn read_settings_at(path: &Path) -> Value {
    let Ok(text) = fs::read_to_string(path) else {
        return Value::Object(Map::new());
    };

    match serde_json::from_str::<Value>(&text) {
        Ok(value) if is_usable(&value) => value,
        _ => {
            // 坏文件改名留档：不删，用户排障时还能看出原来写了什么
            let bad = path.with_extension("json.bad");
            if let Err(err) = fs::rename(path, &bad) {
                eprintln!("设置文件损坏且无法备份：{err}");
            } else {
                eprintln!("设置文件损坏，已备份为 {}", bad.display());
            }
            Value::Object(Map::new())
        }
    }
}

#[tauri::command]
pub fn load_settings(app: tauri::AppHandle) -> Result<Value, String> {
    let root = app.path().app_data_dir().map_err(|err| err.to_string())?;
    Ok(read_settings_at(&settings_path(&root)))
}

#[tauri::command]
pub fn save_settings(app: tauri::AppHandle, settings: Value) -> Result<(), String> {
    if !is_usable(&settings) {
        return Err("设置必须是 JSON 对象".to_string());
    }

    let root = app.path().app_data_dir().map_err(|err| err.to_string())?;
    fs::create_dir_all(&root).map_err(|err| err.to_string())?;
    let path = settings_path(&root);
    let tmp = path.with_extension("json.tmp");

    let json = serde_json::to_vec_pretty(&settings).map_err(|err| err.to_string())?;
    {
        let mut file = fs::File::create(&tmp).map_err(|err| err.to_string())?;
        file.write_all(&json).map_err(|err| err.to_string())?;
        file.sync_all().map_err(|err| err.to_string())?;
    }
    fs::rename(&tmp, &path).map_err(|err| err.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn missing_fields_fall_back_to_defaults() {
        let raw = json!({ "general": { "themeId": "plain" } });
        let merged = merge_defaults(
            &raw,
            &json!({ "general": { "themeId": "default", "colorMode": "system" } }),
        );
        assert_eq!(merged["general"]["themeId"], "plain");
        assert_eq!(merged["general"]["colorMode"], "system");
    }

    #[test]
    fn corrupt_file_is_renamed_bad_and_defaults_returned() {
        // 直接测纯函数：坏 JSON 由 load_at 处理，这里钉住"非对象也是坏"
        assert!(!is_usable(&json!("null")));
        assert!(!is_usable(&json!([])));
        assert!(is_usable(&json!({ "$version": 1 })));
    }

    #[test]
    fn settings_path_sits_next_to_layout() {
        assert_eq!(
            settings_path(Path::new("/tmp/app")),
            PathBuf::from("/tmp/app/settings.json")
        );
    }

    #[test]
    fn arrays_replace_objects_merge() {
        let raw = json!({ "plugins": { "disabled": ["a"] }, "general": { "colorMode": "dark" } });
        let defaults = json!({ "plugins": { "disabled": [], "other": true }, "general": { "colorMode": "system" } });
        let merged = merge_defaults(&raw, &defaults);
        assert_eq!(merged["plugins"]["disabled"], json!(["a"]));
        assert_eq!(merged["plugins"]["other"], true);
        assert_eq!(merged["general"]["colorMode"], "dark");
    }

    #[test]
    fn corrupt_file_is_backed_up_and_read_as_empty() {
        let dir = std::env::temp_dir().join(format!("dp-settings-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let path = settings_path(&dir);
        fs::write(&path, "{ not json").unwrap();

        let value = read_settings_at(&path);
        assert!(value.as_object().unwrap().is_empty());
        assert!(dir.join("settings.json.bad").exists());
        let _ = fs::remove_dir_all(&dir);
    }
}
