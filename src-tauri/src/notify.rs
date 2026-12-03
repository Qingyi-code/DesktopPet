use tauri_plugin_notification::{NotificationExt, PermissionState};

/// 通知能显示多少字由系统决定，这里只挡住明显的误用（整段文本塞进来）
pub const MAX_TITLE: usize = 120;
pub const MAX_BODY: usize = 500;

pub fn validate_notice(title: &str, body: &str) -> Result<(), String> {
    if title.trim().is_empty() && body.trim().is_empty() {
        return Err("通知标题与正文都为空".to_string());
    }
    if title.chars().count() > MAX_TITLE {
        return Err(format!("QUOTA_EXCEEDED: 标题超过 {MAX_TITLE} 字符"));
    }
    if body.chars().count() > MAX_BODY {
        return Err(format!("QUOTA_EXCEEDED: 正文超过 {MAX_BODY} 字符"));
    }
    Ok(())
}

/// 无权限或平台不支持时返回 `false`，由插件决定怎么提示（§8.5）
#[tauri::command]
pub fn plugin_notify(
    app: tauri::AppHandle,
    title: String,
    body: String,
) -> Result<bool, String> {
    validate_notice(&title, &body)?;

    let notification = app.notification();
    let mut state = notification
        .permission_state()
        .unwrap_or(PermissionState::Prompt);
    if state != PermissionState::Granted {
        state = notification
            .request_permission()
            .unwrap_or(PermissionState::Prompt);
    }
    if state != PermissionState::Granted {
        eprintln!("[notify] 无通知权限，降级为面板内提示");
        return Ok(false);
    }

    match notification.builder().title(title).body(body).show() {
        Ok(()) => Ok(true),
        Err(err) => {
            eprintln!("[notify] 发送失败：{err}");
            Ok(false)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blank_notice_is_rejected() {
        assert!(validate_notice("  ", "").is_err());
        assert!(validate_notice("标题", "").is_ok());
    }

    #[test]
    fn overlong_fields_are_rejected_before_sending() {
        let long_title = "标".repeat(MAX_TITLE + 1);
        assert!(validate_notice(&long_title, "")
            .unwrap_err()
            .starts_with("QUOTA_EXCEEDED"));
        let long_body = "文".repeat(MAX_BODY + 1);
        assert!(validate_notice("t", &long_body)
            .unwrap_err()
            .starts_with("QUOTA_EXCEEDED"));
    }

    #[test]
    fn counts_chars_not_bytes() {
        // 120 个中文字符是 360 字节，按字节算会误判
        let title = "标".repeat(MAX_TITLE);
        assert!(validate_notice(&title, "").is_ok());
    }
}
