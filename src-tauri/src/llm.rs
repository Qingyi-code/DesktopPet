use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::ipc::Channel;
use tauri::Manager;

use crate::llm_key;

/// 正在跑的请求：id → 任务句柄。前端 `break` 之后靠它把连接掐掉
pub struct LlmState(pub Mutex<HashMap<String, tauri::async_runtime::JoinHandle<()>>>);

impl Default for LlmState {
    fn default() -> Self {
        Self(Mutex::new(HashMap::new()))
    }
}

#[derive(Deserialize)]
pub struct LlmCall {
    pub id: String,
    pub url: String,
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

async fn run_call(call: LlmCall, key: String, on_event: Channel<LlmEvent>) {
    let client = match reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .build()
    {
        Ok(client) => client,
        Err(err) => {
            send_error(&on_event, "network", None, err.to_string());
            return;
        }
    };

    let response = match client
        .post(&call.url)
        .header("Authorization", format!("Bearer {key}"))
        .header("Accept", "text/event-stream")
        .json(&call.body)
        .send()
        .await
    {
        Ok(response) => response,
        Err(err) => {
            send_error(&on_event, "network", None, err.to_string());
            return;
        }
    };

    if !response.status().is_success() {
        let status = response.status().as_u16();
        let text = response.text().await.unwrap_or_default();
        send_error(&on_event, "http", Some(status), text.chars().take(500).collect());
        return;
    }

    let mut stream = response.bytes_stream();
    let mut buf: Vec<u8> = Vec::new();
    while let Some(chunk) = stream.next().await {
        match chunk {
            Ok(bytes) => {
                buf.extend_from_slice(&bytes);
                for block in take_events(&mut buf) {
                    for data in data_payloads(&block) {
                        // 前端已经走了（卡片销毁 / break）：没人接就停，别继续花额度
                        if on_event.send(LlmEvent::Delta { data }).is_err() {
                            return;
                        }
                    }
                }
            }
            Err(err) => {
                send_error(&on_event, "network", None, err.to_string());
                return;
            }
        }
    }
    let _ = on_event.send(LlmEvent::End);
}

fn send_error(on_event: &Channel<LlmEvent>, kind: &str, status: Option<u16>, message: String) {
    let _ = on_event.send(LlmEvent::Error {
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
    if !(call.url.starts_with("http://") || call.url.starts_with("https://")) {
        send_error(&on_event, "invalid-url", None, format!("接口地址无效：{}", call.url));
        return Ok(());
    }

    let root = app.path().app_data_dir().map_err(|err| err.to_string())?;
    let Some(key) = llm_key::read_api_key(&root) else {
        send_error(&on_event, "no-key", None, "还没有配置 API Key".to_string());
        return Ok(());
    };

    let id = call.id.clone();
    let task_id = id.clone();
    let handle = tauri::async_runtime::spawn(async move {
        run_call(call, key, on_event).await;
        if let Some(state) = app.try_state::<LlmState>() {
            state.0.lock().unwrap().remove(&task_id);
        }
    });
    state.0.lock().unwrap().insert(id, handle);
    Ok(())
}

#[tauri::command]
pub async fn llm_abort(state: tauri::State<'_, LlmState>, id: String) -> Result<(), String> {
    let handle = state.0.lock().unwrap().remove(&id);
    if let Some(handle) = handle {
        handle.abort();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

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
}
