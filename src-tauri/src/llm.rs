use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use futures_util::future::{AbortHandle, Abortable};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::ipc::Channel;
use tauri::Manager;

use crate::llm_key;
use crate::settings::settings_path;

const CHAT_SUFFIX: &str = "/chat/completions";

/// 正在跑的请求：id → (归属令牌, 中止句柄)。
/// 令牌用来区分「同一个 id 的第二条请求」，避免先结束的旧任务把新条目删掉。
pub struct LlmState {
    inner: Mutex<HashMap<String, (u64, AbortHandle)>>,
    next_token: AtomicU64,
}

impl Default for LlmState {
    fn default() -> Self {
        Self {
            inner: Mutex::new(HashMap::new()),
            next_token: AtomicU64::new(1),
        }
    }
}

impl LlmState {
    /// 登记一条请求；同 id 的旧请求会被中止（否则它再也不可能被掐断）。
    pub fn register(&self, id: &str, handle: AbortHandle) -> u64 {
        let token = self.next_token.fetch_add(1, Ordering::Relaxed);
        let mut map = self.inner.lock().unwrap();
        if let Some((_, old)) = map.insert(id.to_string(), (token, handle)) {
            old.abort();
        }
        token
    }

    /// 只有令牌对得上才删：旧任务收尾时不能误删同 id 的新条目。
    pub fn finish(&self, id: &str, token: u64) {
        let mut map = self.inner.lock().unwrap();
        if map.get(id).map(|(t, _)| *t) == Some(token) {
            map.remove(id);
        }
    }

    pub fn abort(&self, id: &str) {
        let handle = self.inner.lock().unwrap().remove(id);
        if let Some((_, handle)) = handle {
            handle.abort();
        }
    }

    #[cfg(test)]
    fn token_of(&self, id: &str) -> Option<u64> {
        self.inner.lock().unwrap().get(id).map(|(t, _)| *t)
    }
}

/// 只有模型 id、接口名与请求体：地址与 Key 都由 Rust 从设置文件里取，
/// 渲染进程能指定 URL 就等于能把用户的 Key 发到任意服务器。
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LlmCall {
    pub id: String,
    pub model_id: String,
    pub endpoint: String,
    pub body: Value,
}

#[derive(Serialize, Clone)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum LlmEvent {
    /// SSE 里 `data:` 后面的原样载荷，解析归前端
    Delta { data: String },
    End,
    Error {
        kind: String,
        status: Option<u16>,
        message: String,
    },
}

/// 设置里一条模型的可用信息。Rust 不提供默认值：文件里没有就当作没配置。
struct ModelConfig {
    /// `openai` 或 `shijiang`
    kind: String,
    base_url: String,
    /// 只有 OpenAI 类型有服务商模型名
    model: Option<String>,
    /// 缺失按关闭处理——这一侧必须是 fail-closed
    allow_plugins: bool,
}

/// 设置里的 llm 组：先按 `models` 找 id；旧结构里只有 `default` 能用。
fn read_model_config(root: &Path, model_id: &str) -> Option<ModelConfig> {
    let text = fs::read_to_string(settings_path(root)).ok()?;
    let value: Value = serde_json::from_str(&text).ok()?;
    let llm = value.get("llm")?;
    let allow_plugins = llm
        .get("allowPlugins")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let model_of = |entry: &Value| {
        entry
            .get("model")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|name| !name.is_empty())
            .map(str::to_string)
    };

    if let Some(models) = llm.get("models").and_then(Value::as_array) {
        let entry = models
            .iter()
            .find(|item| item.get("id").and_then(Value::as_str) == Some(model_id))?;
        let base_url = entry.get("baseUrl")?.as_str()?.trim().to_string();
        if base_url.is_empty() {
            return None;
        }
        let kind = match entry.get("type").and_then(Value::as_str) {
            Some("shijiang") => "shijiang",
            _ => "openai",
        };
        let model = if kind == "openai" {
            model_of(entry)
        } else {
            None
        };
        return Some(ModelConfig {
            kind: kind.to_string(),
            base_url,
            model,
            allow_plugins,
        });
    }

    if model_id != "default" {
        return None;
    }
    let base_url = llm.get("baseUrl")?.as_str()?.trim().to_string();
    if base_url.is_empty() {
        return None;
    }
    Some(ModelConfig {
        kind: "openai".to_string(),
        base_url,
        model: model_of(llm),
        allow_plugins,
    })
}

/// 设置里可能写成 `…/v1`、`…/v1/` 甚至已经写全；非 http(s) 一律不收。
fn chat_url(base: &str) -> Option<String> {
    let trimmed = base.trim().trim_end_matches('/');
    if !(trimmed.starts_with("http://") || trimmed.starts_with("https://")) {
        return None;
    }
    if trimmed.ends_with(CHAT_SUFFIX) {
        Some(trimmed.to_string())
    } else {
        Some(format!("{trimmed}{CHAT_SUFFIX}"))
    }
}

/// 事件块结束位置：空行分隔，LF 与 CRLF 都要认
fn find_break(buf: &[u8]) -> Option<(usize, usize)> {
    let mut i = 0;
    while i + 1 < buf.len() {
        if buf[i] == b'\n' {
            if buf[i + 1] == b'\n' {
                return Some((i, 2));
            }
            if buf[i + 1] == b'\r' && i + 2 < buf.len() && buf[i + 2] == b'\n' {
                return Some((i, 3));
            }
        }
        i += 1;
    }
    None
}

/// 按块解码而不是按网络分片解码：半个汉字留在缓冲里等下一片
pub fn take_events(buf: &mut Vec<u8>) -> Vec<String> {
    let mut blocks = Vec::new();
    while let Some((at, len)) = find_break(buf) {
        blocks.push(
            String::from_utf8_lossy(&buf[..at])
                .trim_end_matches('\r')
                .to_owned(),
        );
        buf.drain(..at + len);
    }
    blocks
}

pub fn data_payloads(block: &str) -> Vec<String> {
    let mut out = Vec::new();
    for line in block.split('\n') {
        let line = line.trim_end_matches('\r');
        let Some(rest) = line.strip_prefix("data:") else {
            continue;
        };
        let payload = rest.strip_prefix(' ').unwrap_or(rest);
        if !payload.is_empty() {
            out.push(payload.to_string());
        }
    }
    out
}

async fn run_openai<F>(url: String, key: String, body: Value, emit: F)
where
    F: Fn(LlmEvent) -> bool,
{
    let client = match reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .build()
    {
        Ok(client) => client,
        Err(err) => {
            send_error(&emit, "network", None, err.to_string());
            return;
        }
    };

    let response = match client
        .post(&url)
        .header("Authorization", format!("Bearer {key}"))
        .header("Accept", "text/event-stream")
        .json(&body)
        .send()
        .await
    {
        Ok(response) => response,
        Err(err) => {
            send_error(&emit, "network", None, err.to_string());
            return;
        }
    };

    if !response.status().is_success() {
        let status = response.status().as_u16();
        let text = response.text().await.unwrap_or_default();
        send_error(&emit, "http", Some(status), text.chars().take(500).collect());
        return;
    }

    let mut stream = response.bytes_stream();
    let mut buf: Vec<u8> = Vec::new();
    let mut saw_data = false;
    let mut emit_block = |block: &str, saw: &mut bool| -> bool {
        for data in data_payloads(block) {
            *saw = true;
            // 前端已经走了（卡片销毁 / break）：没人接就停，别继续花额度
            if !emit(LlmEvent::Delta { data }) {
                return false;
            }
        }
        true
    };

    while let Some(chunk) = stream.next().await {
        match chunk {
            Ok(bytes) => {
                buf.extend_from_slice(&bytes);
                for block in take_events(&mut buf) {
                    if !emit_block(&block, &mut saw_data) {
                        return;
                    }
                }
            }
            Err(err) => {
                send_error(&emit, "network", None, err.to_string());
                return;
            }
        }
    }

    // 末尾没以空行收尾时，残留的那一包不能丢
    if !buf.is_empty() {
        let tail = String::from_utf8_lossy(&buf).into_owned();
        if !emit_block(&tail, &mut saw_data) {
            return;
        }
    }

    // 200 + 非 SSE（配错地址、代理拦截页）：一片 `data:` 都没有，不能当成功
    if !saw_data {
        send_error(
            &emit,
            "server",
            None,
            "接口没有返回任何流式数据，请检查接口地址".to_string(),
        );
        return;
    }

    let _ = emit(LlmEvent::End);
}

fn send_error<F>(emit: &F, kind: &str, status: Option<u16>, message: String)
where
    F: Fn(LlmEvent) -> bool,
{
    let _ = emit(LlmEvent::Error {
        kind: kind.to_string(),
        status,
        message,
    });
}

/// 已经拼好、可以直接发出去的请求：Key 只出现在这一层
enum Wire {
    OpenAi {
        url: String,
        key: String,
        body: Value,
    },
    Shijiang {
        url: String,
        body: Value,
    },
}

fn is_http_url(url: &str) -> bool {
    url.starts_with("http://") || url.starts_with("https://")
}

/// 渲染进程给的 endpoint 必须和模型类型对得上：否则 OpenAI 的 Key 会被发去别处
fn prepare_wire(call: &LlmCall, config: &ModelConfig, key: &str) -> Result<Wire, String> {
    if config.kind == "shijiang" {
        let segment = match call.endpoint.as_str() {
            "chat" => "chat",
            "chat_image" => "chat_image",
            other => return Err(format!("诗酱不支持 {other} 接口")),
        };
        let base = config.base_url.trim().trim_end_matches('/');
        if !is_http_url(base) {
            return Err("接口地址必须是 http(s) 开头".to_string());
        }
        let Value::Object(mut body) = call.body.clone() else {
            return Err("诗酱的请求体必须是对象".to_string());
        };
        // 访问码、用户身份、音乐开关都由 Rust 决定：渲染层写了什么都不算
        body.insert("user".to_string(), Value::String("owner".to_string()));
        body.insert("code".to_string(), Value::String(key.to_string()));
        body.insert("music".to_string(), Value::String(String::new()));
        return Ok(Wire::Shijiang {
            url: format!("{base}/{segment}"),
            body: Value::Object(body),
        });
    }
    if call.endpoint != "chat_completions" {
        return Err(format!("这个模型不支持 {} 接口", call.endpoint));
    }
    let url = chat_url(&config.base_url).ok_or_else(|| "接口地址必须是 http(s) 开头".to_string())?;
    Ok(Wire::OpenAi {
        url,
        key: key.to_string(),
        body: call.body.clone(),
    })
}

async fn run_wire<F>(wire: Wire, emit: F)
where
    F: Fn(LlmEvent) -> bool,
{
    match wire {
        Wire::OpenAi { url, key, body } => run_openai(url, key, body, emit).await,
        Wire::Shijiang { url, body } => run_shijiang(url, body, emit).await,
    }
}

/// 诗酱一次性返回 `{ reply, media }`，整段作为一包 delta 交给前端
async fn run_shijiang<F>(url: String, body: Value, emit: F)
where
    F: Fn(LlmEvent) -> bool,
{
    let client = match reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .build()
    {
        Ok(client) => client,
        Err(err) => {
            send_error(&emit, "network", None, err.to_string());
            return;
        }
    };

    let response = match client.post(&url).json(&body).send().await {
        Ok(response) => response,
        Err(err) => {
            send_error(&emit, "network", None, err.to_string());
            return;
        }
    };

    if !response.status().is_success() {
        let status = response.status().as_u16();
        let text = response.text().await.unwrap_or_default();
        send_error(&emit, "http", Some(status), text.chars().take(500).collect());
        return;
    }

    let text = match response.text().await {
        Ok(text) => text,
        Err(err) => {
            send_error(&emit, "network", None, err.to_string());
            return;
        }
    };
    if text.trim().is_empty() {
        send_error(&emit, "server", None, "诗酱返回了空内容".to_string());
        return;
    }
    if !emit(LlmEvent::Delta { data: text }) {
        return;
    }
    let _ = emit(LlmEvent::End);
}

/// 「测试连接」也要按类型拼请求，但不需要流式
enum Probe {
    OpenAi {
        url: String,
        key: String,
        body: Value,
    },
    Shijiang {
        url: String,
        body: Value,
    },
}

fn prepare_probe(config: &ModelConfig, key: &str) -> Result<Probe, String> {
    if config.kind == "shijiang" {
        let base = config.base_url.trim().trim_end_matches('/');
        if !is_http_url(base) {
            return Err("接口地址必须是 http(s) 开头".to_string());
        }
        return Ok(Probe::Shijiang {
            url: format!("{base}/auth"),
            body: serde_json::json!({ "code": key }),
        });
    }
    let url = chat_url(&config.base_url).ok_or_else(|| "接口地址必须是 http(s) 开头".to_string())?;
    Ok(Probe::OpenAi {
        url,
        key: key.to_string(),
        body: serde_json::json!({
            "model": config.model.clone().unwrap_or_default(),
            "messages": [{ "role": "user", "content": "ping" }],
            "max_tokens": 16,
            "stream": false,
        }),
    })
}

async fn run_probe(probe: Probe) -> Result<(), String> {
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .build()
        .map_err(|err| err.to_string())?;

    let (response, expect_json) = match probe {
        Probe::OpenAi { url, key, body } => (
            client
                .post(&url)
                .header("Authorization", format!("Bearer {key}"))
                .json(&body)
                .send()
                .await
                .map_err(|err| err.to_string())?,
            true,
        ),
        Probe::Shijiang { url, body } => (
            client
                .post(&url)
                .json(&body)
                .send()
                .await
                .map_err(|err| err.to_string())?,
            false,
        ),
    };

    let status = response.status();
    let text = response.text().await.unwrap_or_default();
    if !status.is_success() {
        return Err(format!(
            "HTTP {}：{}",
            status.as_u16(),
            text.chars().take(500).collect::<String>()
        ));
    }
    if expect_json && serde_json::from_str::<Value>(&text).is_err() {
        return Err("接口返回的不是 JSON，请检查接口地址".to_string());
    }
    Ok(())
}

#[tauri::command]
pub async fn llm_request(
    app: tauri::AppHandle,
    state: tauri::State<'_, LlmState>,
    call: LlmCall,
    on_event: Channel<LlmEvent>,
) -> Result<(), String> {
    let fail = |kind: &str, message: &str| {
        let _ = on_event.send(LlmEvent::Error {
            kind: kind.to_string(),
            status: None,
            message: message.to_string(),
        });
        Ok(())
    };

    let root = app.path().app_data_dir().map_err(|err| err.to_string())?;
    let Some(config) = read_model_config(&root, &call.model_id) else {
        return fail("no-config", "还没有配置这个模型的接口地址");
    };
    if !config.allow_plugins {
        return fail("disabled", "用户关闭了插件调用模型");
    }
    let Some(key) = llm_key::read_api_key(&root, &call.model_id) else {
        return fail("no-key", "还没有配置这个模型的 API Key");
    };
    let wire = match prepare_wire(&call, &config, &key) {
        Ok(wire) => wire,
        Err(message) => return fail("invalid-url", &message),
    };

    let (handle, registration) = AbortHandle::new_pair();
    let token = state.register(&call.id, handle);

    let id = call.id.clone();
    let channel = on_event.clone();
    let app_handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let emit = move |event: LlmEvent| channel.send(event).is_ok();
        Abortable::new(run_wire(wire, emit), registration).await;
        if let Some(state) = app_handle.try_state::<LlmState>() {
            state.finish(&id, token);
        }
    });
    Ok(())
}

/// 设置页的「测试连接」：不检查总开关（用户正在配置），失败直接把原因回给界面
#[tauri::command]
pub async fn llm_probe(app: tauri::AppHandle, model_id: String) -> Result<(), String> {
    let root = app.path().app_data_dir().map_err(|err| err.to_string())?;
    let Some(config) = read_model_config(&root, &model_id) else {
        return Err("还没有填接口地址".to_string());
    };
    let Some(key) = llm_key::read_api_key(&root, &model_id) else {
        return Err("还没有填 API Key".to_string());
    };
    let probe = prepare_probe(&config, &key)?;
    run_probe(probe).await
}

#[tauri::command]
pub async fn llm_abort(state: tauri::State<'_, LlmState>, id: String) -> Result<(), String> {
    state.abort(&id);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::sync::{Arc, Mutex as StdMutex};

    #[test]
    fn take_events_handles_lf_and_crlf() {
        let mut buf = b"data: a\n\ndata: b\r\n\r\n".to_vec();
        assert_eq!(
            take_events(&mut buf),
            vec!["data: a".to_string(), "data: b".to_string()]
        );
        assert!(buf.is_empty());
    }

    #[test]
    fn partial_event_stays_in_buffer() {
        let mut buf = b"data: a\n\ndata: par".to_vec();
        assert_eq!(take_events(&mut buf), vec!["data: a".to_string()]);
        assert_eq!(buf, b"data: par".to_vec());
    }

    #[test]
    fn separator_split_across_chunks_still_forms_a_block() {
        let mut buf = b"data: a\n".to_vec();
        assert!(take_events(&mut buf).is_empty());
        buf.push(b'\n');
        assert_eq!(take_events(&mut buf), vec!["data: a".to_string()]);
    }

    #[test]
    fn multibyte_char_split_across_chunks_is_not_corrupted() {
        let bytes = "data: 中文\n\n".as_bytes();
        let mut buf = Vec::new();
        buf.extend_from_slice(&bytes[..8]);
        assert!(take_events(&mut buf).is_empty());
        buf.extend_from_slice(&bytes[8..]);
        assert_eq!(take_events(&mut buf), vec!["data: 中文".to_string()]);
    }

    #[test]
    fn data_payloads_skips_comments_and_strips_space() {
        let block = ": keep-alive\ndata: {\"a\":1}\ndata:[DONE]\n";
        assert_eq!(
            data_payloads(block),
            vec!["{\"a\":1}".to_string(), "[DONE]".to_string()]
        );
    }

    #[test]
    fn chat_url_normalises_trailing_slashes() {
        assert_eq!(
            chat_url("https://api.openai.com/v1").as_deref(),
            Some("https://api.openai.com/v1/chat/completions")
        );
        assert_eq!(
            chat_url("https://api.openai.com/v1/").as_deref(),
            Some("https://api.openai.com/v1/chat/completions")
        );
        assert_eq!(
            chat_url("http://localhost:11434/v1///").as_deref(),
            Some("http://localhost:11434/v1/chat/completions")
        );
        assert_eq!(
            chat_url("https://api.openai.com/v1/chat/completions").as_deref(),
            Some("https://api.openai.com/v1/chat/completions")
        );
    }

    #[test]
    fn chat_url_rejects_non_http_schemes() {
        assert_eq!(chat_url(""), None);
        assert_eq!(chat_url("ftp://example.test/v1"), None);
        assert_eq!(chat_url("file:///etc/passwd"), None);
    }

    fn temp_root(tag: &str, settings: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("dp-llm-{}-{tag}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(settings_path(&dir), settings).unwrap();
        dir
    }

    #[test]
    fn config_without_base_url_counts_as_not_configured() {
        let dir = temp_root("no-url", r#"{"llm":{"allowPlugins":true}}"#);
        assert!(read_model_config(&dir, "default").is_none());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn config_missing_allow_plugins_is_fail_closed() {
        let dir = temp_root("closed", r#"{"llm":{"baseUrl":"https://x.test/v1"}}"#);
        assert_eq!(
            read_model_config(&dir, "default").map(|c| c.allow_plugins),
            Some(false)
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn config_is_found_by_id() {
        let dir = temp_root(
            "by-id",
            r#"{"llm":{"models":[{"id":"a","type":"openai","baseUrl":"https://x.test/v1","model":"m"},{"id":"s","type":"shijiang","baseUrl":"http://127.0.0.1:7863"}],"allowPlugins":true}}"#,
        );
        let a = read_model_config(&dir, "a").unwrap();
        assert_eq!(a.kind, "openai");
        assert_eq!(a.base_url, "https://x.test/v1");
        assert_eq!(a.model.as_deref(), Some("m"));
        let s = read_model_config(&dir, "s").unwrap();
        assert_eq!(s.kind, "shijiang");
        assert!(read_model_config(&dir, "missing").is_none());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn legacy_config_only_works_for_default() {
        let dir = temp_root(
            "legacy",
            r#"{"llm":{"baseUrl":"https://old.test/v1","allowPlugins":true}}"#,
        );
        assert_eq!(
            read_model_config(&dir, "default").unwrap().base_url,
            "https://old.test/v1"
        );
        assert!(read_model_config(&dir, "other").is_none());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn shijiang_wire_injects_code_and_ignores_renderer_secrets() {
        let config = ModelConfig {
            kind: "shijiang".into(),
            base_url: "http://127.0.0.1:7863".into(),
            model: None,
            allow_plugins: true,
        };
        let call = LlmCall {
            id: "1".into(),
            model_id: "s".into(),
            endpoint: "chat".into(),
            body: serde_json::json!({ "message": "hi", "code": "fake", "user": "evil" }),
        };
        let wire = prepare_wire(&call, &config, "real-code").unwrap();
        match wire {
            Wire::Shijiang { url, body } => {
                assert_eq!(url, "http://127.0.0.1:7863/chat");
                assert_eq!(body["code"], "real-code");
                assert_eq!(body["user"], "owner");
                assert_eq!(body["music"], "");
                assert_eq!(body["message"], "hi");
            }
            _ => panic!("expected shijiang wire"),
        }
    }

    #[test]
    fn endpoint_must_match_model_type() {
        let config = ModelConfig {
            kind: "openai".into(),
            base_url: "https://x.test/v1".into(),
            model: Some("m".into()),
            allow_plugins: true,
        };
        let call = LlmCall {
            id: "1".into(),
            model_id: "a".into(),
            endpoint: "chat".into(),
            body: serde_json::json!({}),
        };
        assert!(prepare_wire(&call, &config, "k").is_err());
    }

    #[test]
    fn shijiang_whole_body_is_one_delta() {
        let (addr, handle) = serve_once_addr(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 14\r\nConnection: close\r\n\r\n{\"reply\":\"hi\"}",
        );
        let config = ModelConfig {
            kind: "shijiang".into(),
            base_url: format!("http://{addr}"),
            model: None,
            allow_plugins: true,
        };
        let call = LlmCall {
            id: "1".into(),
            model_id: "s".into(),
            endpoint: "chat".into(),
            body: serde_json::json!({ "message": "hi" }),
        };
        let wire = prepare_wire(&call, &config, "code").unwrap();
        let events = collect_wire(wire);
        handle.join().unwrap();
        assert_eq!(
            events,
            vec!["delta:{\"reply\":\"hi\"}".to_string(), "end".to_string()]
        );
    }

    #[test]
    fn probe_uses_auth_for_shijiang() {
        let config = ModelConfig {
            kind: "shijiang".into(),
            base_url: "http://127.0.0.1:7863/".into(),
            model: None,
            allow_plugins: false,
        };
        match prepare_probe(&config, "code-1").unwrap() {
            Probe::Shijiang { url, body } => {
                assert_eq!(url, "http://127.0.0.1:7863/auth");
                assert_eq!(body, serde_json::json!({ "code": "code-1" }));
            }
            _ => panic!("expected shijiang probe"),
        }
    }

    #[test]
    fn probe_uses_chat_completions_for_openai() {
        let config = ModelConfig {
            kind: "openai".into(),
            base_url: "https://x.test/v1".into(),
            model: Some("m".into()),
            allow_plugins: false,
        };
        match prepare_probe(&config, "sk-1").unwrap() {
            Probe::OpenAi { url, key, body } => {
                assert_eq!(url, "https://x.test/v1/chat/completions");
                assert_eq!(key, "sk-1");
                assert_eq!(body["model"], "m");
                assert_eq!(body["stream"], false);
                assert_eq!(body["max_tokens"], 16);
            }
            _ => panic!("expected openai probe"),
        }
    }

    #[test]
    fn state_ignores_finish_from_a_replaced_request() {
        let state = LlmState::default();
        let (old_handle, _old_reg) = AbortHandle::new_pair();
        let old_token = state.register("id", old_handle.clone());

        let (new_handle, _new_reg) = AbortHandle::new_pair();
        let new_token = state.register("id", new_handle);
        assert!(old_handle.is_aborted(), "同 id 的旧请求必须被中止");

        state.finish("id", old_token);
        assert_eq!(state.token_of("id"), Some(new_token), "旧任务收尾不能删新条目");

        state.finish("id", new_token);
        assert_eq!(state.token_of("id"), None);
    }

    #[test]
    fn abort_drops_the_entry_and_marks_the_handle() {
        let state = LlmState::default();
        let (handle, _reg) = AbortHandle::new_pair();
        state.register("id", handle.clone());
        state.abort("id");
        assert!(handle.is_aborted());
        assert_eq!(state.token_of("id"), None);
    }

    fn serve_once_addr(response: &'static str) -> (std::net::SocketAddr, std::thread::JoinHandle<()>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let join = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut head = [0u8; 4096];
            let _ = stream.read(&mut head);
            stream.write_all(response.as_bytes()).unwrap();
            let _ = stream.flush();
        });
        (addr, join)
    }

    fn serve_once(response: &'static str) -> (String, std::thread::JoinHandle<()>) {
        let (addr, join) = serve_once_addr(response);
        (format!("http://{addr}/v1/chat/completions"), join)
    }

    fn sink() -> (Arc<StdMutex<Vec<String>>>, impl Fn(LlmEvent) -> bool) {
        let events: Arc<StdMutex<Vec<String>>> = Arc::new(StdMutex::new(Vec::new()));
        let sink = events.clone();
        let emit = move |event: LlmEvent| {
            let line = match event {
                LlmEvent::Delta { data } => format!("delta:{data}"),
                LlmEvent::End => "end".to_string(),
                LlmEvent::Error {
                    kind,
                    status,
                    message,
                } => format!("error:{kind}:{status:?}:{message}"),
            };
            sink.lock().unwrap().push(line);
            true
        };
        (events, emit)
    }

    /// 跑一次真实 HTTP 往返，把事件压成字符串方便断言
    fn collect_openai(url: String, body: Value) -> Vec<String> {
        let (events, emit) = sink();
        tauri::async_runtime::block_on(run_openai(url, "sk-test".to_string(), body, emit));
        let out = events.lock().unwrap().clone();
        out
    }

    fn collect_wire(wire: Wire) -> Vec<String> {
        let (events, emit) = sink();
        tauri::async_runtime::block_on(run_wire(wire, emit));
        let out = events.lock().unwrap().clone();
        out
    }

    #[test]
    fn streams_deltas_then_end() {
        let (url, handle) = serve_once(
            "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\ndata: {\"a\":1}\n\ndata: [DONE]\n\n",
        );
        let events = collect_openai(url, serde_json::json!({}));
        handle.join().unwrap();
        assert_eq!(events, vec!["delta:{\"a\":1}", "delta:[DONE]", "end"]);
    }

    #[test]
    fn non_200_reports_status_and_body() {
        let body = "{\"e\":\"no\"}";
        let (url, handle) = serve_once(
            "HTTP/1.1 401 Unauthorized\r\nContent-Length: 10\r\nConnection: close\r\n\r\n{\"e\":\"no\"}",
        );
        let events = collect_openai(url, serde_json::json!({}));
        handle.join().unwrap();
        assert_eq!(body.len(), 10);
        assert_eq!(events.len(), 1);
        assert!(events[0].starts_with("error:http:Some(401):"), "{:?}", events);
        assert!(events[0].contains("{\"e\":\"no\"}"), "{:?}", events);
    }

    #[test]
    fn body_that_is_not_sse_is_an_error_not_an_empty_answer() {
        let (url, handle) = serve_once(
            "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: 5\r\nConnection: close\r\n\r\nhello",
        );
        let events = collect_openai(url, serde_json::json!({}));
        handle.join().unwrap();
        assert_eq!(events.len(), 1, "{:?}", events);
        assert!(events[0].starts_with("error:server:"), "{:?}", events);
    }
}
