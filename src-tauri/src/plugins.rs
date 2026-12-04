use std::fs;
use std::path::{Component, Path, PathBuf};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

/// 单文件上限（§8.4.1）。超了就拒绝，而不是截断后执行半段代码。
pub const MAX_SOURCE_BYTES: u64 = 8 * 1024 * 1024;

pub fn plugins_root(root: &Path) -> PathBuf {
    root.join("plugins")
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SizeSpec {
    pub id: String,
    pub w: u32,
    pub h: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
}

/// 组件窗口的尺寸声明（§8.1）。四个字段全可选：只写一个也要能解析，缺的用宿主缺省补。
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct WindowDecl {
    #[serde(default)]
    pub default_width: Option<u32>,
    #[serde(default)]
    pub default_height: Option<u32>,
    #[serde(default)]
    pub min_width: Option<u32>,
    #[serde(default)]
    pub min_height: Option<u32>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CardDecl {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub default_size: Option<String>,
    #[serde(default)]
    pub sizes: Vec<SizeSpec>,
    #[serde(default)]
    pub window: Option<WindowDecl>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Contributes {
    #[serde(default)]
    pub cards: Vec<CardDecl>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Engines {
    #[serde(default)]
    pub pet: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub version: Option<String>,
    #[serde(default)]
    pub engines: Option<Engines>,
    #[serde(default)]
    pub main: Option<String>,
    #[serde(default)]
    pub contributes: Option<Contributes>,
}

/// 一个目录的扫描结果。坏插件只贡献 `error`，不挡其他插件。
#[derive(Serialize, Clone, Debug)]
pub struct ScannedPlugin {
    pub dir: String,
    pub manifest: Option<Manifest>,
    pub warnings: Vec<String>,
    pub error: Option<String>,
}

fn failed(dir: &str, error: String) -> ScannedPlugin {
    ScannedPlugin {
        dir: dir.to_string(),
        manifest: None,
        warnings: Vec::new(),
        error: Some(error),
    }
}

/// 插件 id 同时是目录名和存储命名空间，只允许不带头点的 token，避免 `..` 与路径分隔符。
pub fn is_safe_token(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

/// 清单里的 `main` 必须是插件目录内的相对路径。
pub fn is_safe_relative(path: &str) -> bool {
    if path.is_empty() {
        return false;
    }
    let p = Path::new(path);
    if p.is_absolute() {
        return false;
    }
    p.components()
        .all(|c| matches!(c, Component::Normal(_) | Component::CurDir))
}

/// `w` 超过 8 列会让卡片横向溢出网格，夹到 8 并记 warning（§8.3.2 落位规则第 5 条）。
fn clamp_sizes(manifest: &mut Manifest) -> Vec<String> {
    let mut warnings = Vec::new();
    let Some(contributes) = manifest.contributes.as_mut() else {
        return warnings;
    };
    for card in contributes.cards.iter_mut() {
        for size in card.sizes.iter_mut() {
            if size.w > 8 {
                warnings.push(format!(
                    "卡片 {} 的档位 {} 宽度 {} 超过 8 列，已夹到 8",
                    card.id, size.id, size.w
                ));
                size.w = 8;
            }
            if size.w == 0 {
                size.w = 1;
                warnings.push(format!("卡片 {} 的档位 {} 宽度为 0，已改为 1", card.id, size.id));
            }
            if size.h == 0 {
                size.h = 1;
                warnings.push(format!("卡片 {} 的档位 {} 高度为 0，已改为 1", card.id, size.id));
            }
        }
    }
    warnings
}

fn validate_manifest(mut manifest: Manifest, dir_name: &str) -> Result<(Manifest, Vec<String>), String> {
    if manifest.id != dir_name {
        return Err(format!(
            "清单 id「{}」与目录名「{}」不一致",
            manifest.id, dir_name
        ));
    }
    if manifest.contributes.is_none() {
        return Err("清单没有 contributes 段".to_string());
    }
    if let Some(contributes) = manifest.contributes.as_ref() {
        for card in &contributes.cards {
            if card.sizes.is_empty() {
                return Err(format!("卡片「{}」没有声明 sizes", card.id));
            }
        }
    }
    let warnings = clamp_sizes(&mut manifest);
    Ok((manifest, warnings))
}

fn load_manifest(dir: &Path) -> Result<Manifest, String> {
    let path = dir.join("manifest.json");
    let text = fs::read_to_string(&path).map_err(|e| format!("读取 manifest.json 失败: {e}"))?;
    serde_json::from_str(&text).map_err(|e| format!("manifest.json 解析失败: {e}"))
}

/// 校验并扫描单个插件目录。坏插件只贡献 `error`，不 panic。
/// 安装时校验 staging 也走它——扫描与安装必须是同一套规则。
pub fn scan_one(dir: &Path) -> ScannedPlugin {
    let name = dir
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or_default()
        .to_string();
    if !is_safe_token(&name) {
        return failed(&name, "目录名不是合法的插件 id".to_string());
    }

    let manifest = match load_manifest(dir) {
        Ok(m) => m,
        Err(err) => return failed(&name, err),
    };

    let (manifest, warnings) = match validate_manifest(manifest, &name) {
        Ok(pair) => pair,
        Err(err) => return failed(&name, err),
    };

    // main 缺省 index.js；声明了就要求文件真的在，免得等到前端 import 才炸
    let main = manifest.main.clone().unwrap_or_else(|| "index.js".to_string());
    if !is_safe_relative(&main) {
        return failed(&name, format!("main「{}」必须是插件目录内的相对路径", main));
    }
    let source = dir.join(&main);
    match fs::metadata(&source) {
        Ok(meta) if meta.len() > MAX_SOURCE_BYTES => {
            return failed(&name, format!("{} 超过 8MB 上限", main));
        }
        Ok(_) => {}
        Err(_) => return failed(&name, format!("找不到入口文件 {}", main)),
    }

    ScannedPlugin {
        dir: dir.to_string_lossy().to_string(),
        manifest: Some(manifest),
        warnings,
        error: None,
    }
}

/// 只读扫描，不执行任何插件代码（§8.4.2 第 1 步）。
pub fn scan_at(root: &Path) -> Vec<ScannedPlugin> {
    let Ok(entries) = fs::read_dir(root) else {
        return Vec::new(); // 用户没装插件是常态，不建目录
    };

    let mut dirs: Vec<PathBuf> = entries
        .filter_map(|entry| entry.ok())
        .map(|entry| entry.path())
        .filter(|path| path.is_dir())
        .collect();
    dirs.sort();

    dirs.iter().map(|dir| scan_one(dir)).collect()
}

/// 按 `pluginId` 读入口源码。路径越界一律拒绝，不返回部分内容。
pub fn read_source_at(root: &Path, plugin_id: &str) -> Result<String, String> {
    if !is_safe_token(plugin_id) {
        return Err("插件 id 不合法".to_string());
    }
    let root_canon = root
        .canonicalize()
        .map_err(|_| "插件目录不存在".to_string())?;
    let dir = root
        .join(plugin_id)
        .canonicalize()
        .map_err(|_| format!("插件目录不存在: {plugin_id}"))?;
    if !dir.starts_with(&root_canon) {
        return Err("插件目录越界".to_string());
    }

    let manifest = load_manifest(&dir)?;
    let main = manifest.main.unwrap_or_else(|| "index.js".to_string());
    if !is_safe_relative(&main) {
        return Err(format!("main「{}」必须是插件目录内的相对路径", main));
    }

    let source_path = dir
        .join(&main)
        .canonicalize()
        .map_err(|_| format!("找不到入口文件 {main}"))?;
    if !source_path.starts_with(&dir) {
        return Err("入口文件越界".to_string());
    }

    let meta = fs::metadata(&source_path).map_err(|e| e.to_string())?;
    if meta.len() > MAX_SOURCE_BYTES {
        return Err("入口文件超过 8MB 上限".to_string());
    }
    fs::read_to_string(&source_path).map_err(|e| e.to_string())
}

fn resolve_root(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(plugins_root(&dir))
}

#[tauri::command]
pub fn list_plugins(app: AppHandle) -> Result<Vec<ScannedPlugin>, String> {
    Ok(scan_at(&resolve_root(&app)?))
}

#[tauri::command]
pub fn read_plugin_source(app: AppHandle, plugin_id: String) -> Result<String, String> {
    read_source_at(&resolve_root(&app)?, &plugin_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn tmp_root(tag: &str) -> PathBuf {
        let root = std::env::temp_dir().join(format!("dp-plugins-{tag}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).unwrap();
        root
    }

    fn write_plugin(root: &Path, dir: &str, manifest: &str, source: &str) {
        let plugin_dir = root.join(dir);
        fs::create_dir_all(&plugin_dir).unwrap();
        fs::File::create(plugin_dir.join("manifest.json"))
            .unwrap()
            .write_all(manifest.as_bytes())
            .unwrap();
        fs::File::create(plugin_dir.join("index.js"))
            .unwrap()
            .write_all(source.as_bytes())
            .unwrap();
    }

    const OK_MANIFEST: &str = r#"{
        "id": "com.test.hello",
        "name": "Hello",
        "version": "0.1.0",
        "main": "index.js",
        "contributes": { "cards": [
            { "id": "hello", "title": "打招呼", "defaultSize": "wide",
              "sizes": [{ "id": "wide", "w": 2, "h": 1 }] }
        ]}
    }"#;

    #[test]
    fn safe_token_rejects_separators_and_dotfiles() {
        assert!(is_safe_token("com.test.hello"));
        assert!(!is_safe_token("../evil"));
        assert!(!is_safe_token("a/b"));
        assert!(!is_safe_token(".hidden"));
        assert!(!is_safe_token(""));
    }

    #[test]
    fn safe_relative_rejects_escape() {
        assert!(is_safe_relative("index.js"));
        assert!(is_safe_relative("dist/main.js"));
        assert!(!is_safe_relative("../outside.js"));
        assert!(!is_safe_relative("/etc/passwd"));
        assert!(!is_safe_relative(""));
    }

    #[test]
    fn missing_plugins_dir_is_empty_not_error() {
        let root = tmp_root("missing");
        assert!(scan_at(&root).is_empty());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn valid_plugin_is_scanned() {
        let root = tmp_root("valid");
        write_plugin(&root, "com.test.hello", OK_MANIFEST, "export function activate(){}");
        let found = scan_at(&root);
        assert_eq!(found.len(), 1);
        assert!(found[0].error.is_none());
        let manifest = found[0].manifest.as_ref().unwrap();
        assert_eq!(manifest.name, "Hello");
        assert_eq!(manifest.contributes.as_ref().unwrap().cards.len(), 1);
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn id_mismatch_with_dir_is_error() {
        let root = tmp_root("mismatch");
        let manifest = OK_MANIFEST.replace("com.test.hello", "com.test.other");
        write_plugin(&root, "com.test.hello", &manifest, "");
        let found = scan_at(&root);
        assert!(found[0].manifest.is_none());
        assert!(found[0].error.is_some());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn card_without_sizes_is_error() {
        let root = tmp_root("nosizes");
        let manifest = r#"{
            "id": "com.test.hello", "name": "Hello",
            "contributes": { "cards": [{ "id": "c", "title": "C", "sizes": [] }] }
        }"#;
        write_plugin(&root, "com.test.hello", manifest, "");
        let found = scan_at(&root);
        assert!(found[0].manifest.is_none());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn oversized_width_is_clamped_with_warning() {
        let root = tmp_root("clamp");
        let manifest = r#"{
            "id": "com.test.hello", "name": "Hello",
            "contributes": { "cards": [
                { "id": "c", "title": "C", "sizes": [{ "id": "s", "w": 12, "h": 1 }] }
            ]}
        }"#;
        write_plugin(&root, "com.test.hello", manifest, "");
        let found = scan_at(&root);
        let manifest = found[0].manifest.as_ref().unwrap();
        let size = &manifest.contributes.as_ref().unwrap().cards[0].sizes[0];
        assert_eq!(size.w, 8);
        assert_eq!(found[0].warnings.len(), 1);
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn missing_entry_file_is_error() {
        let root = tmp_root("noentry");
        let plugin_dir = root.join("com.test.hello");
        fs::create_dir_all(&plugin_dir).unwrap();
        fs::File::create(plugin_dir.join("manifest.json"))
            .unwrap()
            .write_all(OK_MANIFEST.as_bytes())
            .unwrap();
        let found = scan_at(&root);
        assert!(found[0].error.is_some());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn read_source_rejects_escape_and_returns_code() {
        let root = tmp_root("source");
        write_plugin(&root, "com.test.hello", OK_MANIFEST, "export const x = 1");
        assert!(read_source_at(&root, "../etc").is_err());
        assert!(read_source_at(&root, "com.test.missing").is_err());
        assert_eq!(read_source_at(&root, "com.test.hello").unwrap(), "export const x = 1");
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn window_decl_is_parsed_through() {
        let manifest: Manifest = serde_json::from_str(
            r#"{
                "id": "com.test.hello", "name": "Hello",
                "contributes": { "cards": [{
                    "id": "c", "title": "C", "sizes": [{ "id": "s", "w": 1, "h": 1 }],
                    "window": { "defaultWidth": 700, "minHeight": 400 }
                }]}
            }"#,
        )
        .unwrap();
        let window = manifest.contributes.unwrap().cards[0].window.clone().unwrap();
        assert_eq!(window.default_width, Some(700));
        assert_eq!(window.min_height, Some(400));
        assert_eq!(window.default_height, None);
    }

    #[test]
    fn window_decl_is_optional() {
        let manifest: Manifest = serde_json::from_str(OK_MANIFEST).unwrap();
        assert!(manifest.contributes.unwrap().cards[0].window.is_none());
    }

    #[test]
    fn scan_one_scans_a_single_plugin_dir() {
        let root = tmp_root("scanone");
        write_plugin(&root, "com.test.hello", OK_MANIFEST, "export function activate(){}");
        let one = scan_one(&root.join("com.test.hello"));
        assert!(one.error.is_none());
        assert_eq!(one.manifest.as_ref().unwrap().id, "com.test.hello");
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn scan_one_rejects_unsafe_dir_name() {
        let root = tmp_root("scanone-bad");
        let dir = root.join(".hidden");
        fs::create_dir_all(&dir).unwrap();
        let one = scan_one(&dir);
        assert!(one.manifest.is_none());
        assert!(one.error.unwrap().contains("合法的插件 id"));
        fs::remove_dir_all(&root).unwrap();
    }
}
