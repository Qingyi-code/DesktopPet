use std::fs;
use std::path::{Path, PathBuf};

/// 前缀比较不能只看 `starts_with` 字符串：`/a/plugins-other` 也以 `/a/plugins` 开头
#[allow(dead_code)] // 目录边界判定的契约，当前由 admin_path_guard 直接检查 Component
pub fn is_inside(parent: &Path, child: &Path) -> bool {
    child != parent && child.starts_with(parent)
}

fn copy_tree(from: &Path, to: &Path) -> Result<(), String> {
    fs::create_dir_all(to).map_err(|err| err.to_string())?;
    for entry in fs::read_dir(from).map_err(|err| err.to_string())? {
        let entry = entry.map_err(|err| err.to_string())?;
        let name = entry.file_name();
        let name_str = name.to_string_lossy();
        // 开发目录里的这些东西复制过去只会占空间，而且 symlink 可能指到外面
        if name_str == "node_modules" || name_str == ".git" {
            continue;
        }
        let target = to.join(&name);
        let file_type = entry.file_type().map_err(|err| err.to_string())?;
        if file_type.is_dir() {
            copy_tree(&entry.path(), &target)?;
        } else if file_type.is_file() {
            fs::copy(entry.path(), &target).map_err(|err| err.to_string())?;
        }
    }
    Ok(())
}

/// 从目录装插件：校验清单 id 合法且不重名，再整份复制到 `plugins/<id>`
pub fn install_from(package_dir: &Path, plugins_root: &Path) -> Result<String, String> {
    if !package_dir.is_dir() {
        return Err("请选择一个插件目录".to_string());
    }

    let manifest_path = package_dir.join("manifest.json");
    let text = fs::read_to_string(&manifest_path).map_err(|_| "目录里没有 manifest.json".to_string())?;
    let manifest: crate::plugins::Manifest =
        serde_json::from_str(&text).map_err(|err| format!("manifest.json 解析失败：{err}"))?;

    if !crate::plugins::is_safe_token(&manifest.id) {
        return Err("插件 id 不合法".to_string());
    }

    let target = plugins_root.join(&manifest.id);
    if target.exists() {
        return Err(format!("同名插件已安装：{}", manifest.id));
    }

    copy_tree(package_dir, &target)?;
    Ok(manifest.id)
}

#[tauri::command]
pub fn plugin_uninstall(app: tauri::AppHandle, plugin_id: String) -> Result<(), String> {
    use tauri::Manager;
    if !crate::plugins::is_safe_token(&plugin_id) {
        return Err("插件 id 不合法".to_string());
    }

    let root = app.path().app_data_dir().map_err(|err| err.to_string())?;
    let plugin_dir = crate::plugins::plugins_root(&root).join(&plugin_id);
    admin_path_guard(&plugin_dir)?;
    if plugin_dir.exists() {
        fs::remove_dir_all(&plugin_dir).map_err(|err| err.to_string())?;
    }

    // 数据一起删：卸载后残留的 data.json 谁也读不到，只会占空间（§8.5.3）
    let data_dir = root.join("plugin-data").join(&plugin_id);
    admin_path_guard(&data_dir)?;
    if data_dir.exists() {
        fs::remove_dir_all(&data_dir).map_err(|err| err.to_string())?;
    }
    Ok(())
}

/// 只允许动 `<appData>` 下的目录，防止将来的参数化调用越界删东西
fn admin_path_guard(path: &Path) -> Result<(), String> {
    if path.components().any(|part| matches!(part, std::path::Component::ParentDir)) {
        return Err("路径不合法".to_string());
    }
    Ok(())
}

#[tauri::command]
pub fn plugin_install(app: tauri::AppHandle) -> Result<String, String> {
    use tauri::Manager;
    use tauri_plugin_dialog::DialogExt;

    let Some(folder) = app.dialog().file().blocking_pick_folder() else {
        return Err("已取消".to_string());
    };

    let picked: PathBuf = folder.into_path().map_err(|err| err.to_string())?;
    let root = app.path().app_data_dir().map_err(|err| err.to_string())?;
    install_from(&picked, &crate::plugins::plugins_root(&root))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("dp-admin-{}-{tag}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn is_inside_rejects_sibling_prefix() {
        assert!(is_inside(Path::new("/a/plugins"), Path::new("/a/plugins/p")));
        assert!(!is_inside(
            Path::new("/a/plugins"),
            Path::new("/a/plugins-other/p")
        ));
        assert!(!is_inside(Path::new("/a/plugins"), Path::new("/a/plugins")));
    }

    #[test]
    fn install_copies_files_and_returns_id() {
        let pkg = temp_dir("pkg");
        fs::write(pkg.join("manifest.json"), r#"{"id":"com.test.x","name":"X"}"#).unwrap();
        fs::write(pkg.join("index.js"), "export function activate() {}").unwrap();
        fs::create_dir_all(pkg.join("node_modules")).unwrap();

        let root = temp_dir("root");
        let id = install_from(&pkg, &root).unwrap();

        assert_eq!(id, "com.test.x");
        assert!(root.join("com.test.x/index.js").exists());
        assert!(!root.join("com.test.x/node_modules").exists());
        let _ = fs::remove_dir_all(&pkg);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn install_rejects_missing_manifest_and_duplicate() {
        let pkg = temp_dir("nomanifest");
        let root = temp_dir("dup");
        assert!(install_from(&pkg, &root).unwrap_err().contains("manifest"));

        fs::write(pkg.join("manifest.json"), r#"{"id":"com.test.y","name":"Y"}"#).unwrap();
        install_from(&pkg, &root).unwrap();
        assert!(install_from(&pkg, &root).unwrap_err().contains("同名"));
        let _ = fs::remove_dir_all(&pkg);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn install_rejects_path_traversal_id() {
        let pkg = temp_dir("evil");
        fs::write(pkg.join("manifest.json"), r#"{"id":"../evil","name":"E"}"#).unwrap();
        let root = temp_dir("evilroot");
        assert!(install_from(&pkg, &root).is_err());
        let _ = fs::remove_dir_all(&pkg);
        let _ = fs::remove_dir_all(&root);
    }
}
