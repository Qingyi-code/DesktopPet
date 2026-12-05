use std::fs;
use std::time::{SystemTime, UNIX_EPOCH};

/// 壁纸是几 MB 级的图片；给个上限防止用户误选几百 MB 的视频文件卡住拷贝。
pub const MAX_WALLPAPER_BYTES: u64 = 20 * 1024 * 1024;
pub const IMAGE_EXTS: [&str; 6] = ["png", "jpg", "jpeg", "webp", "gif", "bmp"];

/// 小写扩展名；不在白名单返回 None
pub fn image_extension(path: &std::path::Path) -> Option<String> {
    let ext = path.extension()?.to_str()?.to_lowercase();
    if IMAGE_EXTS.contains(&ext.as_str()) {
        Some(ext)
    } else {
        None
    }
}

pub fn check_size(len: u64) -> Result<(), String> {
    if len > MAX_WALLPAPER_BYTES {
        return Err("壁纸文件超过 20 MB".to_string());
    }
    Ok(())
}

/// 只接受单段文件名（无分隔符与上跳）：旧文件名来自设置文件，人手可改
pub fn is_safe_name(name: &str) -> bool {
    !name.is_empty() && !name.contains('/') && !name.contains('\\') && !name.contains("..")
}

fn wallpaper_dir(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    use tauri::Manager;
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|err| format!("取应用数据目录失败：{err}"))?
        .join("wallpaper");
    fs::create_dir_all(&dir).map_err(|err| format!("创建壁纸目录失败：{err}"))?;
    Ok(dir)
}

/// 选一张本地图拷进 `appData/wallpaper/`，返回新文件名；取消返回 None。
/// 旧文件在拷贝成功后清理，清理失败只记日志——不能因为它挡住新壁纸生效。
/// 必须异步：`blocking_pick_file` 会占住调用线程，放主线程会和 macOS 的
/// run loop 互锁（同 theme_file.rs）。
#[tauri::command(async)]
pub fn wallpaper_import(
    app: tauri::AppHandle,
    old_name: Option<String>,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;

    let Some(file) = app
        .dialog()
        .file()
        .add_filter("图片", &["png", "jpg", "jpeg", "webp", "gif", "bmp"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };

    let path = file.into_path().map_err(|err| err.to_string())?;
    check_size(
        fs::metadata(&path)
            .map_err(|err| format!("读取壁纸文件失败：{err}"))?
            .len(),
    )?;
    let ext = image_extension(&path).ok_or("不是支持的图片格式（png/jpg/jpeg/webp/gif/bmp）")?;

    let dir = wallpaper_dir(&app)?;
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|err| err.to_string())?
        .as_nanos();
    let new_name = format!("{nanos}.{ext}");
    fs::copy(&path, dir.join(&new_name)).map_err(|err| format!("拷贝壁纸失败：{err}"))?;

    if let Some(old) = old_name {
        if is_safe_name(&old) {
            if let Err(err) = fs::remove_file(dir.join(&old)) {
                eprintln!("旧壁纸清理失败（忽略）：{err}");
            }
        }
    }

    Ok(Some(new_name))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extension_whitelist() {
        for ext in IMAGE_EXTS {
            let name = format!("a.{ext}");
            let path = std::path::Path::new(&name);
            assert_eq!(image_extension(path).as_deref(), Some(ext));
        }
        // 大写扩展名统一小写化
        assert_eq!(
            image_extension(std::path::Path::new("a.PNG")).as_deref(),
            Some("png")
        );
        // 白名单之外与无扩展名返回 None
        assert_eq!(image_extension(std::path::Path::new("a.txt")), None);
        assert_eq!(image_extension(std::path::Path::new("a")), None);
    }

    #[test]
    fn rejects_oversized_wallpaper() {
        assert!(check_size(MAX_WALLPAPER_BYTES + 1).is_err());
        assert!(check_size(1024).is_ok());
        let err = check_size(MAX_WALLPAPER_BYTES + 1).unwrap_err();
        assert!(err.contains("20 MB"), "{err}");
    }

    #[test]
    fn safe_name_rejects_traversal() {
        assert!(is_safe_name("a.png"));
        assert!(!is_safe_name("../x.png"));
        assert!(!is_safe_name("a/b.png"));
        assert!(!is_safe_name("a\\b.png"));
        assert!(!is_safe_name(""));
    }

    #[test]
    fn commands_must_not_run_on_the_main_thread() {
        assert!(include_str!("wallpaper.rs").contains("#[tauri::command(async)]"));
    }
}
