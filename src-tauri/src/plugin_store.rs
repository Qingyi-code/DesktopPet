use serde_json::{Map, Value};
use std::fs;
use std::io::Write;
use std::path::PathBuf;

/// 单值配额（§8.5.2）。配额不是抠门，是逼插件把二进制放进 files 目录。
pub const MAX_VALUE_BYTES: usize = 256 * 1024;
pub const MAX_TOTAL_BYTES: usize = 1024 * 1024;
/// `set` 之后的静默期
pub const DEBOUNCE_MS: u128 = 400;
/// 一直被写时的兜底：从第一次脏写入起最多等这么久
pub const MAX_WAIT_MS: u128 = 3000;

#[derive(Debug, PartialEq, Eq, Clone)]
pub enum Scope {
    Shared,
    Instance(String),
}

#[derive(Debug, PartialEq)]
pub enum StoreError {
    QuotaExceeded { key: String, limit: usize },
    Io(String),
    /// 插件已卸载：迟到的写入不能再把刚删掉的数据目录建回来
    Gone,
}

impl std::fmt::Display for StoreError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            StoreError::QuotaExceeded { key, limit } => {
                write!(f, "QUOTA_EXCEEDED: key {} 超过 {} 字节", key, limit)
            }
            StoreError::Io(message) => write!(f, "IO: {message}"),
            StoreError::Gone => write!(f, "GONE: 插件已卸载"),
        }
    }
}

/// 一个插件的全部结构化数据。唯一的内存副本住在这里（§8.5.2）：
/// 多个 webview 各自持一份副本时，整份重写会互相覆盖。
pub struct PluginStore {
    path: PathBuf,
    shared: Map<String, Value>,
    instances: Map<String, Value>,
    dirty: bool,
}

fn read_json(path: &PathBuf) -> Option<Value> {
    let text = fs::read_to_string(path).ok()?;
    serde_json::from_str::<Value>(&text).ok()
}

fn section(root: &Value, name: &str) -> Map<String, Value> {
    root.get(name)
        .and_then(|value| value.as_object())
        .cloned()
        .unwrap_or_default()
}

impl PluginStore {
    pub fn load(plugin_id: &str, path: PathBuf) -> Self {
        let root = read_json(&path).or_else(|| {
            // 文件坏了先回退上一版，再不行才当空数据。绝不能让面板因为这个起不来
            let bak = path.with_extension("json.bak");
            let fallback = read_json(&bak);
            if fallback.is_some() {
                eprintln!("[{plugin_id}] data.json 损坏，已回退 data.json.bak");
            }
            fallback
        });

        let (shared, instances) = match root {
            Some(value) => (section(&value, "shared"), section(&value, "instances")),
            None => (Map::new(), Map::new()),
        };

        Self {
            path,
            shared,
            instances,
            dirty: false,
        }
    }

    /// 实例段用 `Map` 装任意对象；这里只做"存在且是对象"的取用
    fn instance_map(&self, instance_id: &str) -> Map<String, Value> {
        self.instances
            .get(instance_id)
            .and_then(|value| value.as_object())
            .cloned()
            .unwrap_or_default()
    }

    fn bucket(&self, scope: &Scope) -> Map<String, Value> {
        match scope {
            Scope::Shared => self.shared.clone(),
            Scope::Instance(id) => self.instance_map(id),
        }
    }

    pub fn get(&self, scope: &Scope, key: &str) -> Option<Value> {
        self.bucket(scope).get(key).cloned()
    }

    pub fn is_dirty(&self) -> bool {
        self.dirty
    }

    pub fn keys(&self, scope: &Scope) -> Vec<String> {
        self.bucket(scope).keys().cloned().collect()
    }

    /// `value == None` 等价于 remove（§8.5.2）
    pub fn set(&mut self, scope: &Scope, key: &str, value: Option<Value>) -> Result<(), StoreError> {
        if let Some(ref next) = value {
            let size = serde_json::to_vec(next).map(|bytes| bytes.len()).unwrap_or(usize::MAX);
            if size > MAX_VALUE_BYTES {
                return Err(StoreError::QuotaExceeded {
                    key: key.to_string(),
                    limit: MAX_VALUE_BYTES,
                });
            }
        }

        let mut next_bucket = self.bucket(scope);
        match value {
            Some(next) => {
                next_bucket.insert(key.to_string(), next);
            }
            None => {
                next_bucket.remove(key);
            }
        }

        // 先在副本上算整份大小，超了就不提交——半途写进去再回滚更容易漏
        let mut candidate = self.clone_maps();
        candidate.apply(scope, &next_bucket);
        let total = candidate.serialized_len();
        if total > MAX_TOTAL_BYTES {
            return Err(StoreError::QuotaExceeded {
                key: key.to_string(),
                limit: MAX_TOTAL_BYTES,
            });
        }

        self.apply(scope, &next_bucket);
        self.dirty = true;
        Ok(())
    }

    pub fn clear(&mut self, scope: &Scope) {
        self.apply(scope, &Map::new());
        self.dirty = true;
    }

    fn clone_maps(&self) -> PluginStore {
        PluginStore {
            path: self.path.clone(),
            shared: self.shared.clone(),
            instances: self.instances.clone(),
            dirty: self.dirty,
        }
    }

    fn apply(&mut self, scope: &Scope, bucket: &Map<String, Value>) {
        match scope {
            Scope::Shared => self.shared = bucket.clone(),
            Scope::Instance(id) => {
                if bucket.is_empty() {
                    self.instances.remove(id);
                } else {
                    self.instances
                        .insert(id.clone(), Value::Object(bucket.clone()));
                }
            }
        }
    }

    fn to_value(&self) -> Value {
        let mut root = Map::new();
        root.insert("$version".to_string(), Value::from(1));
        root.insert("shared".to_string(), Value::Object(self.shared.clone()));
        root.insert("instances".to_string(), Value::Object(self.instances.clone()));
        Value::Object(root)
    }

    fn serialized_len(&self) -> usize {
        serde_json::to_vec(&self.to_value())
            .map(|bytes| bytes.len())
            .unwrap_or(usize::MAX)
    }

    /// 原子写：tmp → fsync → rename；rename 之前把上一版留成 .bak
    pub fn flush(&mut self) -> Result<(), StoreError> {
        if !self.dirty {
            return Ok(());
        }
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent).map_err(|err| StoreError::Io(err.to_string()))?;
        }
        if self.path.exists() {
            let bak = self.path.with_extension("json.bak");
            fs::copy(&self.path, &bak).map_err(|err| StoreError::Io(err.to_string()))?;
        }

        let json = serde_json::to_vec_pretty(&self.to_value())
            .map_err(|err| StoreError::Io(err.to_string()))?;
        let tmp = self.path.with_extension("json.tmp");
        {
            let mut file = fs::File::create(&tmp).map_err(|err| StoreError::Io(err.to_string()))?;
            file.write_all(&json)
                .map_err(|err| StoreError::Io(err.to_string()))?;
            file.sync_all().map_err(|err| StoreError::Io(err.to_string()))?;
        }
        fs::rename(&tmp, &self.path).map_err(|err| StoreError::Io(err.to_string()))?;
        self.dirty = false;
        Ok(())
    }
}

pub fn should_flush(ms_since_last_set: u128, ms_since_first_dirty: u128) -> bool {
    ms_since_last_set >= DEBOUNCE_MS || ms_since_first_dirty >= MAX_WAIT_MS
}

use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{Manager, State};

struct Managed {
    store: PluginStore,
    last_set: Instant,
    first_dirty: Option<Instant>,
}

/// 每个插件一份，按 pluginId 惰性创建。前端所有 get/set 都打到这里（§8.5.2）
pub struct PluginManager {
    root: PathBuf,
    entries: Mutex<HashMap<String, Arc<Mutex<Managed>>>>,
    /// 卸载过、还没重新装上的插件：迟到的写入一律拒绝，否则会把删掉的数据目录写回来
    gone: Mutex<HashSet<String>>,
}

fn scope_of(instance_id: Option<&str>) -> Scope {
    match instance_id {
        Some(id) if !id.is_empty() => Scope::Instance(id.to_string()),
        _ => Scope::Shared,
    }
}

impl PluginManager {
    pub fn new(root: PathBuf) -> Self {
        Self {
            root,
            entries: Mutex::new(HashMap::new()),
            gone: Mutex::new(HashSet::new()),
        }
    }

    fn is_gone(&self, plugin_id: &str) -> bool {
        self.gone.lock().unwrap().contains(plugin_id)
    }

    fn entry(&self, plugin_id: &str) -> Arc<Mutex<Managed>> {
        let mut entries = self.entries.lock().unwrap();
        entries
            .entry(plugin_id.to_string())
            .or_insert_with(|| {
                let path = self.root.join(plugin_id).join("data.json");
                Arc::new(Mutex::new(Managed {
                    store: PluginStore::load(plugin_id, path),
                    last_set: Instant::now(),
                    first_dirty: None,
                }))
            })
            .clone()
    }

    pub fn get(&self, plugin_id: &str, instance_id: Option<&str>, key: &str) -> Option<Value> {
        let entry = self.entry(plugin_id);
        let managed = entry.lock().unwrap();
        managed.store.get(&scope_of(instance_id), key)
    }

    pub fn set(
        &self,
        plugin_id: &str,
        instance_id: Option<&str>,
        key: &str,
        value: Option<Value>,
    ) -> Result<(), StoreError> {
        if self.is_gone(plugin_id) {
            return Err(StoreError::Gone);
        }
        let entry = self.entry(plugin_id);
        let mut managed = entry.lock().unwrap();
        managed.store.set(&scope_of(instance_id), key, value)?;
        let now = Instant::now();
        managed.last_set = now;
        if managed.first_dirty.is_none() {
            managed.first_dirty = Some(now);
        }
        Ok(())
    }

    pub fn keys(&self, plugin_id: &str, instance_id: Option<&str>) -> Vec<String> {
        let entry = self.entry(plugin_id);
        let managed = entry.lock().unwrap();
        managed.store.keys(&scope_of(instance_id))
    }

    pub fn clear(&self, plugin_id: &str, instance_id: Option<&str>) {
        if self.is_gone(plugin_id) {
            return;
        }
        let entry = self.entry(plugin_id);
        let mut managed = entry.lock().unwrap();
        managed.store.clear(&scope_of(instance_id));
        let now = Instant::now();
        managed.last_set = now;
        if managed.first_dirty.is_none() {
            managed.first_dirty = Some(now);
        }
    }

    pub fn flush(&self, plugin_id: &str) {
        let entry = self.entry(plugin_id);
        let mut managed = entry.lock().unwrap();
        if let Err(err) = managed.store.flush() {
            eprintln!("[{plugin_id}] 数据落盘失败: {err}");
        } else {
            managed.first_dirty = None;
        }
    }

    /// 卸载插件时把内存里的那份丢掉：不摘掉缓存，后台 flusher 会把刚删的数据目录重建出来，
    /// 重装后读到的还是旧的。这里不落盘——目录随后就要删。
    /// 同时记下"已卸载"：还在跑的卡片窗口直到被销毁前都可能写一次，那些写入必须失败。
    pub fn forget(&self, plugin_id: &str) {
        self.entries.lock().unwrap().remove(plugin_id);
        self.gone.lock().unwrap().insert(plugin_id.to_string());
    }

    /// 插件重新装上，解除上面的封锁
    pub fn admit(&self, plugin_id: &str) {
        self.gone.lock().unwrap().remove(plugin_id);
    }

    pub fn flush_all(&self) {
        let entries: Vec<_> = self.entries.lock().unwrap().values().cloned().collect();
        for entry in entries {
            let mut managed = entry.lock().unwrap();
            if let Err(err) = managed.store.flush() {
                eprintln!("数据落盘失败: {err}");
            }
        }
    }

    /// 后台线程每 100ms 调一次：到期就落盘。写失败重试一次，仍失败只记日志（§8.5.2）
    pub fn tick(&self) {
        let now = Instant::now();
        let entries: Vec<_> = self.entries.lock().unwrap().values().cloned().collect();
        for entry in entries {
            let mut managed = entry.lock().unwrap();
            if !managed.store.is_dirty() {
                managed.first_dirty = None;
                continue;
            }
            let since_last = now.duration_since(managed.last_set).as_millis();
            let since_first = managed
                .first_dirty
                .map(|stamp| now.duration_since(stamp).as_millis())
                .unwrap_or(0);
            if !should_flush(since_last, since_first) {
                continue;
            }
            if managed.store.flush().is_err() && managed.store.flush().is_err() {
                eprintln!("插件数据无法保存：磁盘或权限问题");
            }
            managed.first_dirty = None;
        }
    }
}

const BAD_PLUGIN_ID: &str = "插件 id 不合法";

fn check_id(plugin_id: &str) -> Result<(), String> {
    if crate::plugins::is_safe_token(plugin_id) {
        Ok(())
    } else {
        Err(BAD_PLUGIN_ID.to_string())
    }
}

#[tauri::command]
pub fn plugin_storage_get(
    state: State<'_, PluginManager>,
    plugin_id: String,
    instance_id: Option<String>,
    key: String,
) -> Result<Option<Value>, String> {
    check_id(&plugin_id)?;
    Ok(state.get(&plugin_id, instance_id.as_deref(), &key))
}

#[tauri::command]
pub fn plugin_storage_set(
    state: State<'_, PluginManager>,
    plugin_id: String,
    instance_id: Option<String>,
    key: String,
    value: Option<Value>,
) -> Result<(), String> {
    check_id(&plugin_id)?;
    state
        .set(&plugin_id, instance_id.as_deref(), &key, value)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn plugin_storage_keys(
    state: State<'_, PluginManager>,
    plugin_id: String,
    instance_id: Option<String>,
) -> Result<Vec<String>, String> {
    check_id(&plugin_id)?;
    Ok(state.keys(&plugin_id, instance_id.as_deref()))
}

#[tauri::command]
pub fn plugin_storage_clear(
    state: State<'_, PluginManager>,
    plugin_id: String,
    instance_id: Option<String>,
) -> Result<(), String> {
    check_id(&plugin_id)?;
    state.clear(&plugin_id, instance_id.as_deref());
    Ok(())
}

#[tauri::command]
pub fn plugin_storage_flush(
    state: State<'_, PluginManager>,
    plugin_id: String,
) -> Result<(), String> {
    check_id(&plugin_id)?;
    state.flush(&plugin_id);
    Ok(())
}

/// 后台落盘线程。没有它，`set` 之后要等到窗口关闭才落盘
pub fn spawn_flusher(app: tauri::AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(100));
        if let Some(manager) = app.try_state::<PluginManager>() {
            manager.tick();
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    static SEQ: AtomicUsize = AtomicUsize::new(0);

    fn temp_path() -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "dp-store-{}-{}",
            std::process::id(),
            SEQ.fetch_add(1, Ordering::Relaxed)
        ));
        let _ = fs::remove_dir_all(&dir);
        dir.join("data.json")
    }

    fn store() -> (PluginStore, PathBuf) {
        let path = temp_path();
        (PluginStore::load("com.test.p", path.clone()), path)
    }

    const A: &str = "inst_A";
    const B: &str = "inst_B";

    #[test]
    fn set_then_get_is_immediate() {
        let (mut s, _) = store();
        let scope = Scope::Instance(A.to_string());
        assert_eq!(s.get(&scope, "elapsed"), None);
        s.set(&scope, "elapsed", Some(Value::from(42))).unwrap();
        assert_eq!(s.get(&scope, "elapsed"), Some(Value::from(42)));
    }

    #[test]
    fn undefined_value_removes_key() {
        let (mut s, _) = store();
        let scope = Scope::Shared;
        s.set(&scope, "text", Some(Value::from("hi"))).unwrap();
        s.set(&scope, "text", None).unwrap();
        assert_eq!(s.get(&scope, "text"), None);
        assert!(s.keys(&scope).is_empty());
    }

    #[test]
    fn scopes_do_not_leak_into_each_other() {
        let (mut s, _) = store();
        s.set(&Scope::Instance(A.to_string()), "text", Some(Value::from("a")))
            .unwrap();
        s.set(&Scope::Instance(B.to_string()), "text", Some(Value::from("b")))
            .unwrap();
        s.set(&Scope::Shared, "text", Some(Value::from("shared")))
            .unwrap();
        assert_eq!(
            s.get(&Scope::Instance(A.to_string()), "text"),
            Some(Value::from("a"))
        );
        assert_eq!(
            s.get(&Scope::Instance(B.to_string()), "text"),
            Some(Value::from("b"))
        );
        assert_eq!(s.get(&Scope::Shared, "text"), Some(Value::from("shared")));
    }

    #[test]
    fn value_over_limit_is_quota_exceeded() {
        let (mut s, _) = store();
        let big = Value::from("x".repeat(MAX_VALUE_BYTES + 10));
        let err = s
            .set(&Scope::Shared, "big", Some(big))
            .unwrap_err();
        assert!(matches!(err, StoreError::QuotaExceeded { .. }));
    }

    #[test]
    fn total_over_limit_is_quota_exceeded() {
        let (mut s, _) = store();
        // 5 × 250KB 仍在单值上限内，但总和超过 1MB
        let chunk = Value::from("y".repeat(250 * 1024));
        for index in 0..4 {
            s.set(&Scope::Shared, &format!("k{index}"), Some(chunk.clone()))
                .unwrap();
        }
        let err = s.set(&Scope::Shared, "k4", Some(chunk)).unwrap_err();
        assert!(matches!(err, StoreError::QuotaExceeded { .. }));
    }

    #[test]
    fn flush_then_load_round_trips() {
        let (mut s, path) = store();
        s.set(&Scope::Instance(A.to_string()), "todos", Some(Value::from("写文档")))
            .unwrap();
        s.flush().unwrap();

        let reloaded = PluginStore::load("com.test.p", path.clone());
        assert_eq!(
            reloaded.get(&Scope::Instance(A.to_string()), "todos"),
            Some(Value::from("写文档"))
        );
        let _ = fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn corrupt_file_falls_back_to_bak() {
        let (mut s, path) = store();
        s.set(&Scope::Shared, "keep", Some(Value::from(1))).unwrap();
        s.flush().unwrap();
        s.set(&Scope::Shared, "keep", Some(Value::from(2))).unwrap();
        s.flush().unwrap(); // 此时 .bak 保存的是 keep = 1

        fs::write(&path, "{ not json").unwrap();
        let reloaded = PluginStore::load("com.test.p", path.clone());
        assert_eq!(reloaded.get(&Scope::Shared, "keep"), Some(Value::from(1)));
        let _ = fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn flush_keeps_previous_version_as_bak() {
        let (mut s, path) = store();
        s.set(&Scope::Shared, "v", Some(Value::from(1))).unwrap();
        s.flush().unwrap();
        s.set(&Scope::Shared, "v", Some(Value::from(2))).unwrap();
        s.flush().unwrap();

        let bak = fs::read_to_string(path.with_extension("json.bak")).unwrap();
        assert!(bak.contains("\"v\": 1"));
        let _ = fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn should_flush_honours_debounce_and_max_wait() {
        assert!(!should_flush(200, 200));
        assert!(should_flush(400, 800));
        assert!(should_flush(100, 3000));
    }

    #[test]
    fn forget_drops_cached_store_and_stops_writing_back() {
        let root = temp_path().parent().unwrap().to_path_buf();
        let manager = PluginManager::new(root.clone());
        manager.set("p", Some("i1"), "k", Some(Value::from(1))).unwrap();
        manager.flush("p");
        assert!(root.join("p/data.json").exists());

        manager.forget("p");
        // 卸载流程就是 forget → 删目录；先断言 get 为空会从磁盘把旧值读回来
        fs::remove_dir_all(root.join("p")).unwrap();
        assert!(manager.get("p", Some("i1"), "k").is_none());

        manager.tick();
        manager.flush_all();
        assert!(!root.join("p").exists());
    }

    #[test]
    fn writes_after_uninstall_are_rejected_until_admitted() {
        let root = temp_path().parent().unwrap().to_path_buf();
        let manager = PluginManager::new(root.clone());
        manager.set("p", Some("i1"), "k", Some(Value::from(1))).unwrap();
        manager.flush("p");

        // 卸载：摘缓存 + 删目录，此后迟到的写入不能把目录建回来
        manager.forget("p");
        fs::remove_dir_all(root.join("p")).unwrap();
        assert!(manager.set("p", Some("i1"), "k", Some(Value::from(2))).is_err());
        manager.tick();
        manager.flush_all();
        assert!(!root.join("p").exists());

        // 重新装上：放行
        manager.admit("p");
        manager.set("p", Some("i1"), "k", Some(Value::from(3))).unwrap();
        manager.flush("p");
        assert!(root.join("p/data.json").exists());
        let _ = fs::remove_dir_all(&root);
    }
}
