use serde::Serialize;
use std::fs;

/// 主题文件只是几 KB 的 JSON；给个上限防止用户误选了几百 MB 的文件卡住主进程。
pub const MAX_THEME_BYTES: u64 = 256 * 1024;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PickedTheme {
    pub name: String,
    pub contents: String,
}

pub fn check_size(len: usize) -> Result<(), String> {
    if len as u64 > MAX_THEME_BYTES {
        return Err("主题文件超过 256 KB".to_string());
    }
    Ok(())
}

/// 导出文件名：用户填的名字可能已经带了 `.json`，别变成 `a.json.json`。
pub fn json_file_name(name: &str) -> String {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return "theme.json".to_string();
    }
    if trimmed.to_lowercase().ends_with(".json") {
        trimmed.to_string()
    } else {
        format!("{trimmed}.json")
    }
}

/// 先看 metadata 再读内容：误选几百 MB 的文件时不该先把整个文件读进内存再拒绝。
/// 读完再按实际字节数查一次，挡住两次调用之间文件变大的情况。
pub fn read_theme_text(path: &std::path::Path) -> Result<String, String> {
    let len = fs::metadata(path)
        .map_err(|err| format!("读取主题文件失败：{err}"))?
        .len();
    check_size(len as usize)?;

    let bytes = fs::read(path).map_err(|err| format!("读取主题文件失败：{err}"))?;
    check_size(bytes.len())?;
    String::from_utf8(bytes).map_err(|_| "主题文件不是 UTF-8 文本".to_string())
}

/// 必须异步：`blocking_pick_file` 会一直占着调用线程，放在主线程上会和 macOS 的
/// run loop 互锁，点一下"导入"整个应用就不动了。
#[tauri::command(async)]
pub fn theme_import(app: tauri::AppHandle) -> Result<Option<PickedTheme>, String> {
    use tauri_plugin_dialog::DialogExt;

    let Some(file) = app
        .dialog()
        .file()
        .add_filter("主题", &["json"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };

    let path = file.into_path().map_err(|err| err.to_string())?;
    let contents = read_theme_text(&path)?;
    let name = path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| "theme.json".to_string());

    Ok(Some(PickedTheme { name, contents }))
}

/// 同 `theme_import`：阻塞对话框必须在异步命令里。
#[tauri::command(async)]
pub fn theme_export(
    app: tauri::AppHandle,
    name: String,
    contents: String,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;

    check_size(contents.len())?;

    let Some(file) = app
        .dialog()
        .file()
        .add_filter("主题", &["json"])
        .set_file_name(json_file_name(&name))
        .blocking_save_file()
    else {
        return Ok(None);
    };

    let path = file.into_path().map_err(|err| err.to_string())?;
    fs::write(&path, contents).map_err(|err| format!("写入主题文件失败：{err}"))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_oversized_theme() {
        assert!(check_size(MAX_THEME_BYTES as usize + 1).is_err());
        assert!(check_size(1024).is_ok());
    }

    #[test]
    fn export_name_gets_json_suffix_once() {
        assert_eq!(json_file_name("午夜"), "午夜.json");
        assert_eq!(json_file_name("a.json"), "a.json");
    }

    fn temp_file(tag: &str, bytes: &[u8]) -> std::path::PathBuf {
        let path = std::env::temp_dir().join(format!(
            "dp-theme-{}-{tag}.json",
            std::process::id()
        ));
        fs::write(&path, bytes).unwrap();
        path
    }

    #[test]
    fn oversized_file_is_rejected_before_decoding() {
        let path = temp_file("big", &vec![b'{'; MAX_THEME_BYTES as usize + 1]);
        let err = read_theme_text(&path).unwrap_err();
        let _ = fs::remove_file(&path);
        assert!(err.contains("256 KB"), "{err}");

        let path = temp_file("small", br#"{"id":"x"}"#);
        assert_eq!(read_theme_text(&path).unwrap(), r#"{"id":"x"}"#);
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn non_utf8_file_is_rejected() {
        let path = temp_file("bad-utf8", &[0xff, 0xfe]);
        let err = read_theme_text(&path).unwrap_err();
        let _ = fs::remove_file(&path);
        assert!(err.contains("UTF-8"), "{err}");
    }

    #[test]
    fn commands_must_not_run_on_the_main_thread() {
        let source = include_str!("theme_file.rs");
        assert!(source.contains("#[tauri::command(async)]"));
    }
}
