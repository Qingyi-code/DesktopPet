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

/// 只有 `id` 与 `body`：地址与 Key 都由 Rust 从设置文件里取，
/// 渲染进程能指定 URL 就等于能把用户的 Key 发到任意服务器。
#[derive(Deserialize)]
pub struct LlmCall {
    pub id: String,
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

struct LlmConfig {
    base_url: String,
    allow_plugins: bool,
}

/// 设置里的 llm 组。Rust 不提供默认值：文件里没有就当作没配置。
/// `allowPlugins` 缺失按关闭处理——这一侧必须是 fail-closed。
fn read_llm_config(root: &Path) -> Option<LlmConfig> {
    let text = fs::read_to_string(settings_path(root)).ok()?;
    let value: Value = serde_json::from_str(&text).ok()?;
    let llm = value.get("llm")?;
    let base_url = llm.get("baseUrl")?.as_str()?.trim().to_string();
    if base_url.is_empty() {
        return None;
    }
    let allow_plugins = llm
        .get("allowPlugins")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    Some(LlmConfig {
        base_url,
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

async fn run_call<F>(url: String, key: String, body: Value, emit: F)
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
    let Some(config) = read_llm_config(&root) else {
        return fail("no-config", "还没有配置模型接口地址");
    };
    if !config.allow_plugins {
        return fail("disabled", "用户关闭了插件调用模型");
    }
    let Some(url) = chat_url(&config.base_url) else {
        return fail("invalid-url", "接口地址必须是 http(s) 开头");
    };
    let Some(key) = llm_key::read_api_key(&root, "default") else {
        return fail("no-key", "还没有配置 API Key");
    };

    let (handle, registration) = AbortHandle::new_pair();
    let token = state.register(&call.id, handle);

    let id = call.id.clone();
    let body = call.body;
    let channel = on_event.clone();
    let app_handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let emit = move |event: LlmEvent| channel.send(event).is_ok();
        Abortable::new(run_call(url, key, body, emit), registration).await;
        if let Some(state) = app_handle.try_state::<LlmState>() {
            state.finish(&id, token);
        }
    });
    Ok(())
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
        assert!(read_llm_config(&dir).is_none());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn config_missing_allow_plugins_is_fail_closed() {
        let dir = temp_root("closed", r#"{"llm":{"baseUrl":"https://x.test/v1"}}"#);
        assert_eq!(read_llm_config(&dir).map(|c| c.allow_plugins), Some(false));
        let _ = fs::remove_dir_all(&dir);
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

    fn serve_once(response: &'static str) -> (String, std::thread::JoinHandle<()>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let join = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut head = [0u8; 4096];
            let _ = stream.read(&mut head);
            stream.write_all(response.as_bytes()).unwrap();
            let _ = stream.flush();
        });
        (format!("http://{addr}/v1/chat/completions"), join)
    }

    /// 跑一次真实 HTTP 往返，把事件压成字符串方便断言
    fn collect(url: String, body: Value) -> Vec<String> {
        let events: Arc<StdMutex<Vec<String>>> = Arc::new(StdMutex::new(Vec::new()));
        let sink = events.clone();
        tauri::async_runtime::block_on(run_call(url, "sk-test".to_string(), body, move |event| {
            let line = match event {
                LlmEvent::Delta { data } => format!("delta:{data}"),
                LlmEvent::End => "end".to_string(),
                LlmEvent::Error { kind, status, message } => {
                    format!("error:{kind}:{status:?}:{message}")
                }
            };
            sink.lock().unwrap().push(line);
            true
        }));
        let out = events.lock().unwrap().clone();
        out
    }

    #[test]
    fn streams_deltas_then_end() {
        let (url, handle) = serve_once(
            "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\ndata: {\"a\":1}\n\ndata: [DONE]\n\n",
        );
        let events = collect(url, serde_json::json!({}));
        handle.join().unwrap();
        assert_eq!(events, vec!["delta:{\"a\":1}", "delta:[DONE]", "end"]);
    }

    #[test]
    fn non_200_reports_status_and_body() {
        let body = "{\"e\":\"no\"}";
        let (url, handle) = serve_once(
            "HTTP/1.1 401 Unauthorized\r\nContent-Length: 10\r\nConnection: close\r\n\r\n{\"e\":\"no\"}",
        );
        let events = collect(url, serde_json::json!({}));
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
        let events = collect(url, serde_json::json!({}));
        handle.join().unwrap();
        assert_eq!(events.len(), 1, "{:?}", events);
        assert!(events[0].starts_with("error:server:"), "{:?}", events);
    }
}
