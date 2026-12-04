use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::ipc::{InvokeBody, Request};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

/// 单文件上限（§8.5.3）
pub const FILE_MAX_BYTES: u64 = 50 * 1024 * 1024;
/// 单插件合计上限（§8.5.3）
pub const PLUGIN_MAX_BYTES: u64 = 200 * 1024 * 1024;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SavedFile {
    pub name: String,
    pub size: u64,
    pub mime: String,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct FileEntry {
    pub name: String,
    pub size: u64,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Usage {
    pub bytes: u64,
    pub limit_bytes: u64,
    pub file_count: u32,
}

pub fn files_dir(app_data: &Path, plugin_id: &str, instance_id: &str) -> PathBuf {
    app_data
        .join("plugin-data")
        .join(plugin_id)
        .join("files")
        .join(instance_id)
}

pub fn generated_name(instance_id: &str, now_ms: u128, salt: u32, ext: &str) -> String {
    format!("{instance_id}-{now_ms}-{salt:04x}.{ext}")
}

/// 上限只做加法，不做减法：`incoming` 加上已有占用超过限制就拒绝（§8.5.3 配额）
pub fn check_quota(existing_bytes: u64, incoming: u64, limit_bytes: u64) -> Result<(), String> {
    let total = existing_bytes.saturating_add(incoming);
    if total > limit_bytes {
        return Err(format!(
            "QUOTA_EXCEEDED: 已用 {existing_bytes} 字节，本次 {incoming} 字节，上限 {limit_bytes}"
        ));
    }
    Ok(())
}

/// 实例 id 与文件名都只允许单段：`..`、分隔符、空串一律拒绝（§8.5.3 路径穿越）
fn is_safe_segment(value: &str) -> bool {
    !value.is_empty() && !value.contains('/') && !value.contains('\\') && value != "." && value != ".."
}

fn normalize_ext(ext: &str) -> String {
    let cleaned: String = ext
        .trim_start_matches('.')
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .take(8)
        .collect::<String>()
        .to_ascii_lowercase();
    if cleaned.is_empty() {
        "bin".to_string()
    } else {
        cleaned
    }
}

fn push_ext(out: &mut Vec<String>, ext: &str) {
    let cleaned = ext.trim_start_matches('.').to_ascii_lowercase();
    if cleaned.is_empty() || out.iter().any(|existing| existing == &cleaned) {
        return;
    }
    out.push(cleaned);
}

/// 对话框只认扩展名，`image/*` 这类 MIME 通配必须在前端之外先展开（§8.5.3）
pub fn accept_to_extensions(accept: &[String]) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for raw in accept {
        match raw.trim().to_ascii_lowercase().as_str() {
            "image/*" => {
                for ext in ["png", "jpg", "jpeg", "gif", "webp"] {
                    push_ext(&mut out, ext);
                }
            }
            "video/*" => {
                for ext in ["mp4", "webm"] {
                    push_ext(&mut out, ext);
                }
            }
            "audio/*" => {
                for ext in ["mp3", "wav"] {
                    push_ext(&mut out, ext);
                }
            }
            "" => {}
            other => push_ext(&mut out, other),
        }
    }
    out
}

pub fn mime_for(ext: &str) -> &'static str {
    match ext {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "json" => "application/json",
        _ => "application/octet-stream",
    }
}

fn now_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

fn next_salt() -> u32 {
    static SEQ: AtomicU32 = AtomicU32::new(0);
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.subsec_nanos())
        .unwrap_or(0);
    nanos ^ SEQ.fetch_add(1, Ordering::Relaxed).wrapping_mul(0x9E37_79B9)
}

fn total_bytes(dir: &Path) -> Result<u64, String> {
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(0),
        Err(err) => return Err(format!("IO: 读目录失败：{err}")),
    };

    let mut total = 0u64;
    for entry in entries.flatten() {
        if let Ok(meta) = entry.metadata() {
            if meta.is_file() {
                total = total.saturating_add(meta.len());
            }
        }
    }
    Ok(total)
}

pub fn save_at(
    dir: &Path,
    instance_id: &str,
    ext: &str,
    bytes: &[u8],
) -> Result<SavedFile, String> {
    save_at_limited(dir, instance_id, ext, bytes, PLUGIN_MAX_BYTES)
}

pub fn save_at_limited(
    dir: &Path,
    instance_id: &str,
    ext: &str,
    bytes: &[u8],
    limit_bytes: u64,
) -> Result<SavedFile, String> {
    if !is_safe_segment(instance_id) {
        return Err("插件文件：实例 id 不合法".to_string());
    }

    let ext = normalize_ext(ext);
    fs::create_dir_all(dir).map_err(|err| format!("IO: 创建目录失败：{err}"))?;

    let existing = total_bytes(dir)?;
    let per_file_limit = limit_bytes.min(FILE_MAX_BYTES);
    check_quota(0, bytes.len() as u64, per_file_limit)?;
    check_quota(existing, bytes.len() as u64, limit_bytes)?;

    // 同一毫秒两次 save 会撞时间戳，靠随机后缀兜住；5 次都撞说明目录异常
    let now = now_ms();
    let mut name = None;
    for _ in 0..5 {
        let candidate = generated_name(instance_id, now, next_salt(), &ext);
        if !dir.join(&candidate).exists() {
            name = Some(candidate);
            break;
        }
    }
    let name = name.ok_or_else(|| "IO: 文件名冲突".to_string())?;

    let part = dir.join(format!("{name}.part"));
    let write = (|| -> Result<(), String> {
        let mut file = fs::File::create(&part).map_err(|err| format!("IO: 创建失败：{err}"))?;
        file.write_all(bytes)
            .map_err(|err| format!("IO: 写入失败：{err}"))?;
        file.sync_all()
            .map_err(|err| format!("IO: 落盘失败：{err}"))?;
        fs::rename(&part, dir.join(&name)).map_err(|err| format!("IO: 改名失败：{err}"))?;
        Ok(())
    })();

    if let Err(err) = write {
        let _ = fs::remove_file(&part);
        return Err(err);
    }

    Ok(SavedFile {
        name,
        size: bytes.len() as u64,
        mime: mime_for(&ext).to_string(),
    })
}

pub fn list_at(dir: &Path) -> Result<Vec<FileEntry>, String> {
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(err) => return Err(format!("IO: 读目录失败：{err}")),
    };

    let mut files: Vec<FileEntry> = entries
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.ends_with(".part") {
                return None;
            }
            let meta = entry.metadata().ok()?;
            if !meta.is_file() {
                return None;
            }
            Some(FileEntry {
                name,
                size: meta.len(),
            })
        })
        .collect();
    files.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(files)
}

pub fn remove_at(dir: &Path, instance_id: &str, name: &str) -> Result<(), String> {
    if !is_safe_segment(instance_id) || !is_safe_segment(name) {
        return Err("插件文件：文件名不合法".to_string());
    }
    match fs::remove_file(dir.join(name)) {
        Ok(()) => Ok(()),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(err) => Err(format!("IO: 删除失败：{err}")),
    }
}

/// 统计整个插件（跨实例）的占用，配额是插件级的
pub fn usage_at(plugin_files_root: &Path) -> Result<Usage, String> {
    let entries = match fs::read_dir(plugin_files_root) {
        Ok(entries) => entries,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            return Ok(Usage {
                bytes: 0,
                limit_bytes: PLUGIN_MAX_BYTES,
                file_count: 0,
            })
        }
        Err(err) => return Err(format!("IO: 读目录失败：{err}")),
    };

    let mut bytes = 0u64;
    let mut file_count = 0u32;
    for entry in entries.flatten() {
        if !entry.path().is_dir() {
            continue;
        }
        for file in list_at(&entry.path())? {
            bytes = bytes.saturating_add(file.size);
            file_count = file_count.saturating_add(1);
        }
    }

    Ok(Usage {
        bytes,
        limit_bytes: PLUGIN_MAX_BYTES,
        file_count,
    })
}

fn app_root(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|err| err.to_string())
}

fn checked_plugin_id(plugin_id: &str) -> Result<(), String> {
    if crate::plugins::is_safe_token(plugin_id) {
        Ok(())
    } else {
        Err("插件 id 不合法".to_string())
    }
}

fn header(request: &Request<'_>, name: &'static str) -> Result<String, String> {
    request
        .headers()
        .get(name)
        .and_then(|value| value.to_str().ok())
        .map(|value| value.to_string())
        .ok_or_else(|| format!("缺少请求头 {name}"))
}

/// 二进制走原始 body：50MB 走 JSON 数字数组会先撑爆内存（§8.5.3）
#[tauri::command]
pub fn plugin_files_save(app: tauri::AppHandle, request: Request<'_>) -> Result<SavedFile, String> {
    let plugin_id = header(&request, "x-plugin-id")?;
    let instance_id = header(&request, "x-instance-id")?;
    let ext = request
        .headers()
        .get("x-ext")
        .and_then(|value| value.to_str().ok())
        .unwrap_or("bin")
        .to_string();

    checked_plugin_id(&plugin_id)?;

    let bytes = match request.body() {
        InvokeBody::Raw(bytes) => bytes,
        _ => return Err("plugin_files_save 需要二进制 body".to_string()),
    };

    let dir = files_dir(&app_root(&app)?, &plugin_id, &instance_id);
    save_at(&dir, &instance_id, &ext, bytes)
}

/// 选中的文件由宿主复制进私有目录，不留对原路径的引用（§8.5.3）
/// 必须异步：`blocking_pick_files` 会一直占着调用线程，放在主线程上会和 macOS 的
/// run loop 互锁，选一次文件整个应用就不动了。
#[tauri::command(async)]
pub fn plugin_files_pick(
    app: tauri::AppHandle,
    plugin_id: String,
    instance_id: String,
    accept: Vec<String>,
    multiple: bool,
) -> Result<Vec<SavedFile>, String> {
    checked_plugin_id(&plugin_id)?;
    if !is_safe_segment(&instance_id) {
        return Err("插件文件：实例 id 不合法".to_string());
    }

    let extensions = accept_to_extensions(&accept);
    let mut dialog = app.dialog().file();
    if !extensions.is_empty() {
        let refs: Vec<&str> = extensions.iter().map(|ext| ext.as_str()).collect();
        dialog = dialog.add_filter("可接受的文件", &refs);
    }

    let paths: Vec<std::path::PathBuf> = if multiple {
        dialog
            .blocking_pick_files()
            .unwrap_or_default()
            .into_iter()
            .filter_map(|file| file.into_path().ok())
            .collect()
    } else {
        dialog
            .blocking_pick_file()
            .and_then(|file| file.into_path().ok())
            .into_iter()
            .collect()
    };

    // 取消选择 = 空数组，不是错误
    if paths.is_empty() {
        return Ok(Vec::new());
    }

    let dir = files_dir(&app_root(&app)?, &plugin_id, &instance_id);
    let mut saved = Vec::new();
    for path in paths {
        let ext = path
            .extension()
            .map(|value| value.to_string_lossy().to_string())
            .unwrap_or_else(|| "bin".to_string());
        let bytes = fs::read(&path).map_err(|err| format!("IO: 读取选中文件失败：{err}"))?;
        saved.push(save_at(&dir, &instance_id, &ext, &bytes)?);
    }
    Ok(saved)
}

#[tauri::command]
pub fn plugin_files_list(
    app: tauri::AppHandle,
    plugin_id: String,
    instance_id: String,
) -> Result<Vec<FileEntry>, String> {
    checked_plugin_id(&plugin_id)?;
    let dir = files_dir(&app_root(&app)?, &plugin_id, &instance_id);
    list_at(&dir)
}

#[tauri::command]
pub fn plugin_files_remove(
    app: tauri::AppHandle,
    plugin_id: String,
    instance_id: String,
    name: String,
) -> Result<(), String> {
    checked_plugin_id(&plugin_id)?;
    let dir = files_dir(&app_root(&app)?, &plugin_id, &instance_id);
    remove_at(&dir, &instance_id, &name)
}

#[tauri::command]
pub fn plugin_files_usage(app: tauri::AppHandle, plugin_id: String) -> Result<Usage, String> {
    checked_plugin_id(&plugin_id)?;
    let root = app_root(&app)?.join("plugin-data").join(&plugin_id).join("files");
    usage_at(&root)
}

/// 前端拼 URL 需要绝对目录；目录不存在也返回路径（第一次 save 时才创建）
#[tauri::command]
pub fn plugin_files_dir(
    app: tauri::AppHandle,
    plugin_id: String,
    instance_id: String,
) -> Result<String, String> {
    checked_plugin_id(&plugin_id)?;
    if !is_safe_segment(&instance_id) {
        return Err("插件文件：实例 id 不合法".to_string());
    }
    Ok(files_dir(&app_root(&app)?, &plugin_id, &instance_id)
        .to_string_lossy()
        .to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    /// 同 plugin_admin：阻塞对话框不能跑在主线程上，否则 macOS 上对话框和 run loop 互锁
    #[test]
    fn pick_command_must_not_run_on_the_main_thread() {
        let source = include_str!("plugin_files.rs");
        let head = &source[..source.find("fn plugin_files_pick").unwrap()];
        let attr = head
            .lines()
            .rev()
            .find(|line| line.contains("tauri::command"))
            .unwrap();
        assert!(
            attr.contains("async"),
            "plugin_files_pick 用了阻塞对话框，必须是 #[tauri::command(async)]：{attr}"
        );
    }

    static SEQ: AtomicUsize = AtomicUsize::new(0);

    fn dir() -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "dp-files-{}-{}",
            std::process::id(),
            SEQ.fetch_add(1, Ordering::Relaxed)
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn rejects_traversal_names() {
        assert!(save_at(&dir(), "inst_A", "png", b"x").is_ok());
        assert!(remove_at(&dir(), "inst_A", "../data.json").is_err());
    }

    #[test]
    fn generated_name_is_unique_per_salt() {
        let a = generated_name("inst_A", 1_700_000_000_000, 0x1a2b, "png");
        let b = generated_name("inst_A", 1_700_000_000_000, 0x1a2c, "png");
        assert!(a.starts_with("inst_A-1700000000000-"));
        assert_ne!(a, b);
    }

    #[test]
    fn quota_is_checked_before_writing() {
        assert!(check_quota(0, 1024, 2048).is_ok());
        let err = check_quota(1536, 1024, 2048).unwrap_err();
        assert!(err.starts_with("QUOTA_EXCEEDED"));
    }

    #[test]
    fn failed_save_leaves_no_part_file() {
        let d = dir();
        // 限额 4 字节、写 8 字节：必在落盘前失败
        let err = save_at_limited(&d, "inst_A", "png", b"01234567", 4).unwrap_err();
        assert!(err.starts_with("QUOTA_EXCEEDED"));
        let names: Vec<String> = std::fs::read_dir(&d)
            .map(|it| {
                it.filter_map(|e| e.ok())
                    .map(|e| e.file_name().to_string_lossy().to_string())
                    .collect()
            })
            .unwrap_or_default();
        assert!(
            names.iter().all(|n| !n.ends_with(".part")),
            "留了半成品：{names:?}"
        );
        assert_eq!(names.len(), 0);
    }

    #[test]
    fn save_list_remove_round_trips_without_part_files() {
        let d = dir();
        let saved = save_at(&d, "inst_A", "PNG", b"hello").unwrap();
        assert!(saved.name.starts_with("inst_A-"));
        assert!(saved.name.ends_with(".png"));
        assert_eq!(saved.mime, "image/png");

        let listed = list_at(&d).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].size, 5);

        remove_at(&d, "inst_A", &saved.name).unwrap();
        assert!(list_at(&d).unwrap().is_empty());
        // 删不存在的文件不是错误
        assert!(remove_at(&d, "inst_A", "nope.png").is_ok());
    }

    #[test]
    fn accept_filters_use_extension_only() {
        // "image/*" 这种 MIME 通配不能直接交给对话框，必须转成扩展名列表
        assert_eq!(
            accept_to_extensions(&["image/*".into(), ".mp4".into()]),
            vec!["png", "jpg", "jpeg", "gif", "webp", "mp4"]
        );
        assert_eq!(
            accept_to_extensions(&["video/*".into(), "MP4".into()]),
            vec!["mp4", "webm"]
        );
        assert!(accept_to_extensions(&[]).is_empty());
    }

    #[test]
    fn usage_counts_all_instances() {
        let root = dir();
        save_at(&root.join("inst_A"), "inst_A", "png", b"12345").unwrap();
        save_at(&root.join("inst_B"), "inst_B", "png", b"123").unwrap();
        let usage = usage_at(&root).unwrap();
        assert_eq!(usage.file_count, 2);
        assert_eq!(usage.bytes, 8);
        assert_eq!(usage.limit_bytes, PLUGIN_MAX_BYTES);
    }
}
