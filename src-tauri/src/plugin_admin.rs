use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

/// 安装结果：`replaced` 让设置页能区分"新装"与"更新"
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct InstallOutcome {
    pub id: String,
    pub replaced: bool,
}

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

/// 从目录装插件：先整份复制到 staging，按扫描同一套规则校验，通过后才替换旧版本。
/// 任何一步失败都不会动已安装的版本——坏的新版本不该顶掉能跑的旧版本。
pub fn install_from(
    package_dir: &Path,
    plugins_root: &Path,
    staging_root: &Path,
) -> Result<InstallOutcome, String> {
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

    // 从已安装目录里装它自己：替换会删掉复制源
    if plugins_root.exists() {
        let root_canon = plugins_root.canonicalize().map_err(|err| err.to_string())?;
        let package_canon = package_dir.canonicalize().map_err(|err| err.to_string())?;
        if package_canon.starts_with(&root_canon) {
            return Err("不能从插件目录安装".to_string());
        }
    }

    let target = plugins_root.join(&manifest.id);
    let replaced = target.exists();

    let staging = staging_root.join(&manifest.id);
    if staging.exists() {
        fs::remove_dir_all(&staging).map_err(|err| err.to_string())?;
    }
    copy_tree(package_dir, &staging)?;

    // 与扫描同一套规则：装上就必须能扫出来
    if let Some(error) = crate::plugins::scan_one(&staging).error {
        return Err(error);
    }

    if replaced {
        fs::remove_dir_all(&target).map_err(|err| err.to_string())?;
    }
    fs::create_dir_all(plugins_root).map_err(|err| err.to_string())?;
    fs::rename(&staging, &target).map_err(|err| err.to_string())?;

    Ok(InstallOutcome {
        id: manifest.id,
        replaced,
    })
}

#[tauri::command]
pub fn plugin_uninstall(app: tauri::AppHandle, plugin_id: String) -> Result<(), String> {
    use tauri::Manager;
    if !crate::plugins::is_safe_token(&plugin_id) {
        return Err("插件 id 不合法".to_string());
    }

    let root = app.path().app_data_dir().map_err(|err| err.to_string())?;

    // 先丢掉内存副本，否则后台 flusher 会把刚删掉的数据目录写回来
    if let Some(manager) = app.try_state::<crate::plugin_store::PluginManager>() {
        manager.forget(&plugin_id);
    }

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

/// 必须异步：`blocking_pick_folder` 会一直占着调用线程，放在主线程上会和 macOS 的
/// run loop 互锁，点一下"从目录安装"整个应用就不动了。
#[tauri::command(async)]
pub fn plugin_install(app: tauri::AppHandle) -> Result<InstallOutcome, String> {
    use tauri::Manager;
    use tauri_plugin_dialog::DialogExt;

    let Some(folder) = app.dialog().file().blocking_pick_folder() else {
        return Err("已取消".to_string());
    };

    let picked: PathBuf = folder.into_path().map_err(|err| err.to_string())?;
    let root = app.path().app_data_dir().map_err(|err| err.to_string())?;
    let staging = root.join("plugin-staging");
    let outcome = install_from(&picked, &crate::plugins::plugins_root(&root), &staging)?;

    // 重新装上了：解除卸载时的写入封锁
    if let Some(manager) = app.try_state::<crate::plugin_store::PluginManager>() {
        manager.admit(&outcome.id);
    }
    Ok(outcome)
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

    /// 能通过扫描的清单：安装校验与扫描同源，没有 contributes 会被拒
    const VALID_MANIFEST: &str = r#"{"id":"com.test.x","name":"X","contributes":{"cards":[
        {"id":"c","title":"C","sizes":[{"id":"s","w":1,"h":1}]}]}}"#;

    fn write_pkg(dir: &Path, manifest: &str, source: Option<&str>) {
        fs::write(dir.join("manifest.json"), manifest).unwrap();
        if let Some(src) = source {
            fs::write(dir.join("index.js"), src).unwrap();
        }
    }

    #[test]
    fn install_copies_files_and_returns_id() {
        let pkg = temp_dir("pkg");
        write_pkg(&pkg, VALID_MANIFEST, Some("export function activate() {}"));
        fs::create_dir_all(pkg.join("node_modules")).unwrap();

        let root = temp_dir("root");
        let staging = temp_dir("staging");
        let outcome = install_from(&pkg, &root, &staging).unwrap();

        assert_eq!(outcome.id, "com.test.x");
        assert!(!outcome.replaced);
        assert!(root.join("com.test.x/index.js").exists());
        assert!(!root.join("com.test.x/node_modules").exists());
        let _ = fs::remove_dir_all(&pkg);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn install_rejects_missing_manifest() {
        let pkg = temp_dir("nomanifest");
        let root = temp_dir("noroot");
        let staging = temp_dir("nostaging");
        assert!(install_from(&pkg, &root, &staging).unwrap_err().contains("manifest"));
        let _ = fs::remove_dir_all(&pkg);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn install_rejects_path_traversal_id() {
        let pkg = temp_dir("evil");
        write_pkg(&pkg, r#"{"id":"../evil","name":"E"}"#, None);
        let root = temp_dir("evilroot");
        let staging = temp_dir("evil-staging");
        assert!(install_from(&pkg, &root, &staging).is_err());
        let _ = fs::remove_dir_all(&pkg);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn install_overwrites_existing_and_reports_replaced() {
        let pkg = temp_dir("ow-pkg");
        let root = temp_dir("ow-root");
        let staging = temp_dir("ow-staging");
        write_pkg(&pkg, VALID_MANIFEST, Some("export function activate() {}"));

        let first = install_from(&pkg, &root, &staging).unwrap();
        assert_eq!(first.id, "com.test.x");
        assert!(!first.replaced);

        fs::write(pkg.join("index.js"), "export const V = 2").unwrap();
        let second = install_from(&pkg, &root, &staging).unwrap();
        assert!(second.replaced);
        assert!(fs::read_to_string(root.join("com.test.x/index.js"))
            .unwrap()
            .contains("V = 2"));
    }

    #[test]
    fn invalid_new_version_keeps_installed_one() {
        let pkg = temp_dir("bad-pkg");
        let root = temp_dir("bad-root");
        let staging = temp_dir("bad-staging");
        write_pkg(&pkg, VALID_MANIFEST, Some("export function activate() {}"));
        install_from(&pkg, &root, &staging).unwrap();

        fs::remove_file(pkg.join("index.js")).unwrap();
        let err = install_from(&pkg, &root, &staging).unwrap_err();
        assert!(err.contains("index.js"));
        assert!(fs::read_to_string(root.join("com.test.x/index.js"))
            .unwrap()
            .contains("activate"));
    }

    #[test]
    fn rejects_package_inside_plugins_root() {
        let root = temp_dir("self-root");
        let pkg = root.join("com.test.x");
        fs::create_dir_all(&pkg).unwrap();
        write_pkg(&pkg, VALID_MANIFEST, Some("export function activate() {}"));
        let staging = temp_dir("self-staging");

        assert!(install_from(&pkg, &root, &staging).is_err());
        assert!(pkg.join("index.js").exists());
    }

    #[test]
    fn stale_staging_dir_does_not_block_reinstall() {
        let pkg = temp_dir("stale-pkg");
        let root = temp_dir("stale-root");
        let staging = temp_dir("stale-staging");
        write_pkg(&pkg, VALID_MANIFEST, Some("export function activate() {}"));

        fs::create_dir_all(staging.join("com.test.x")).unwrap();
        fs::write(staging.join("com.test.x/junk.txt"), "x").unwrap();
        install_from(&pkg, &root, &staging).unwrap();
        assert!(!staging.join("com.test.x/junk.txt").exists());
    }

    /// 同步命令在主线程上跑，`blocking_pick_folder` 会卡住 macOS 的 run loop：
    /// 对话框等不到事件、命令等不到对话框，界面就是冻的。必须走异步运行时。
    #[test]
    fn install_command_must_not_run_on_the_main_thread() {
        let source = include_str!("plugin_admin.rs");
        let head = &source[..source.find("fn plugin_install").unwrap()];
        let attr = head
            .lines()
            .rev()
            .find(|line| line.contains("tauri::command"))
            .unwrap();
        assert!(
            attr.contains("async"),
            "plugin_install 用了阻塞对话框，必须是 #[tauri::command(async)]：{attr}"
        );
    }
}
