# 诗酱桌宠 1.0.24 后端 API 文档

> 本文档基于对 `ShijiangSetup_1.0.24.exe` 的静态逆向分析整理。安装向导本身没有后端请求；所有 API 逻辑均来自其内嵌客户端 `client\ShijiangPet.exe` 的主脚本 `deskpet`。未进行服务端抓包或数据库验证。

## 1. 基本信息

- 客户端版本：`1.0.24`
- 默认服务地址：`http://127.0.0.1:7863`
- 请求库：Python `requests`
- JSON 请求默认由 `requests` 自动设置 `Content-Type: application/json`
- 未发现签名、时间戳、nonce、AES/RSA 等加签或加密逻辑
- 访问码 `code` 在多数接口中以明文 JSON 字段传输

### 1.1 配置来源

客户端从以下文件读取 API 地址和访问码：

```text
%APPDATA%\Shijiang\settings.json
```

配置字段：

```json
{
  "api_base": "http://127.0.0.1:7863",
  "access_code": "your-access-code"
}
```

读取规则：

- `api_base` 会去除尾部 `/`
- 打包客户端中，如果 `api_base` 不存在，默认值为空字符串，客户端会打开连接设置
- 连接设置界面的默认地址是 `http://127.0.0.1:7863`
- `access_code` 不存在时为空字符串

本文档中用 `base` 表示去除尾部 `/` 后的 `api_base`。

### 1.2 固定字段

| 字段 | 值 | 说明 |
|---|---|---|
| `user` | `owner` | 聊天、图片聊天、主动消息接口固定使用 |
| `code` | `<access_code>` | 访问码，明文传输 |
| `music` | `""` 或 `"标题 - 歌手"` | 当前 Windows 媒体会话正在播放时拼接，未播放为空字符串 |

---

## 2. 接口总览

| 方法 | 路径 | 用途 | 超时 |
|---|---|---|---:|
| `POST` | `/auth` | 校验访问码 | 4 秒启动检查 / 6 秒设置界面 |
| `POST` | `/chat` | 文本聊天 | 150 秒 |
| `POST` | `/chat_image` | 图片聊天 / 识图 | 180 秒 |
| `POST` | `/proactive` | 定时主动消息 | 120 秒 |
| `GET` | `/shortcuts` | 获取共享快捷方式 | 8 秒 |
| `POST` | `/shortcuts` | 上传共享快捷方式 | 8 秒 |
| `POST` | `/client/version` | 检查客户端版本 | 15 秒 |
| `GET` | `<url>` | 下载更新包 | 600 秒 |
| `GET` | `<media.url>` | 下载聊天媒体 | 30 秒 |

---

## 3. 鉴权接口

### 3.1 校验访问码

```http
POST {base}/auth
Content-Type: application/json
```

请求体：

```json
{
  "code": "your-access-code"
}
```

成功响应，`HTTP 200`：

```json
{
  "auth_disabled": true,
  "name": "访问码名称",
  "used": 3,
  "daily": 20
}
```

响应字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `auth_disabled` | bool | 存在且为真时，表示服务器未开启访问码验证 |
| `name` | string | 访问码名称；缺失时客户端显示 `未命名` |
| `used` | int | 今日已使用次数 |
| `daily` | int | 每日额度 |

状态码：

| 状态码 | 客户端行为 |
|---|---|
| `200` | 保存配置并继续 |
| `401` | 提示访问码无效或已失效 |
| 其他非 `200` | 设置界面提示访问码无效或已失效 |

curl 示例：

```bash
curl -X POST 'http://127.0.0.1:7863/auth' \
  -H 'Content-Type: application/json' \
  -d '{"code":"your-access-code"}'
```

---

## 4. 聊天接口

### 4.1 文本聊天

```http
POST {base}/chat
Content-Type: application/json
```

请求体：

```json
{
  "user": "owner",
  "message": "你好",
  "code": "your-access-code",
  "music": ""
}
```

字段说明：

| 字段 | 类型 | 说明 |
|---|---|---|
| `user` | string | 固定为 `owner` |
| `message` | string | 用户输入文本 |
| `code` | string | 访问码 |
| `music` | string | 当前播放歌曲，格式为 `标题 - 歌手`；未播放为空字符串 |

成功响应：

```json
{
  "reply": "你好呀",
  "media": []
}
```

响应字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `reply` | string | 文本回复；缺失时按空字符串处理 |
| `media` | array | 媒体项数组；缺失时按空数组处理 |

状态码：

| 状态码 | 客户端行为 |
|---|---|
| `401` | 提示“访问码无效或已失效” |
| `429` | 提示“今天的聊天次数用完了” |
| 其他 | 尝试解析 JSON；失败则显示连接错误 |

curl 示例：

```bash
curl -X POST 'http://127.0.0.1:7863/chat' \
  -H 'Content-Type: application/json' \
  -d '{
    "user": "owner",
    "message": "你好",
    "code": "your-access-code",
    "music": ""
  }'
```

---

### 4.2 图片聊天 / 识图

```http
POST {base}/chat_image
Content-Type: application/json
```

请求体：

```json
{
  "user": "owner",
  "message": "这张图是什么",
  "image": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ...",
  "code": "your-access-code",
  "music": ""
}
```

字段说明：

| 字段 | 类型 | 说明 |
|---|---|---|
| `user` | string | 固定为 `owner` |
| `message` | string | 用户附加文本 |
| `image` | string | JPEG Data URL |
| `code` | string | 访问码 |
| `music` | string | 当前播放歌曲，未播放为空字符串 |

图片编码规则：

1. 打开图片并转换为 RGB
2. 最长边缩放到 `1280`
3. 编码为 JPEG
4. JPEG 质量为 `88`
5. 加上前缀 `data:image/jpeg;base64,`

成功响应：

```json
{
  "reply": "这是一张……",
  "media": []
}
```

状态码：

| 状态码 | 客户端行为 |
|---|---|
| `401` | 提示访问码无效或已失效 |
| `429` | 提示“今天的识图次数用完了” |
| 其他 | 尝试解析 JSON；失败则显示连接错误 |

---

### 4.3 主动消息

```http
POST {base}/proactive
Content-Type: application/json
```

请求体：

```json
{
  "user": "owner",
  "code": "your-access-code",
  "music": "晴天 - 周杰伦"
}
```

字段说明：

| 字段 | 类型 | 说明 |
|---|---|---|
| `user` | string | 固定为 `owner` |
| `code` | string | 访问码 |
| `music` | string | 当前播放歌曲，未播放为空字符串 |

成功响应：

```json
{
  "reply": "该喝水啦",
  "media": []
}
```

状态码：

| 状态码 | 客户端行为 |
|---|---|
| `401` | 静默忽略 |
| `429` | 静默忽略 |
| 其他 | 尝试解析 JSON；失败时静默忽略 |

---

## 5. 共享快捷方式接口

### 5.1 获取共享快捷方式

```http
GET {base}/shortcuts
X-Access-Code: your-access-code
```

该接口是唯一使用请求头传递访问码的接口。

请求头：

| Header | 值 |
|---|---|
| `X-Access-Code` | `<access_code>` |

成功响应，`HTTP 200`：

```json
{
  "enabled": true,
  "items": [
    {
      "name": "示例站点",
      "url": "https://example.com"
    }
  ],
  "owner": true
}
```

响应字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `enabled` | bool | 共享是否开启；缺失时默认 `false` |
| `items` | array | 快捷方式列表 |
| `owner` | bool | 当前访问码是否为 owner；客户端据此控制同步开关 |

`items` 元素清洗规则：

- 必须是对象
- 必须有 `url`
- `url` 必须匹配 `^https?://`
- `name` 缺失时使用 `url`
- `name` 最多 60 个字符
- `url` 最多 500 个字符
- 最多处理前 80 项

非 `200` 或异常时客户端返回：

```json
{
  "ok": false,
  "status": "<HTTP 状态码>"
}
```

curl 示例：

```bash
curl 'http://127.0.0.1:7863/shortcuts' \
  -H 'X-Access-Code: your-access-code'
```

---

### 5.2 上传共享快捷方式

```http
POST {base}/shortcuts
Content-Type: application/json
```

请求体：

```json
{
  "code": "your-access-code",
  "items": [
    {
      "name": "示例站点",
      "url": "https://example.com"
    }
  ],
  "enabled": true
}
```

字段说明：

| 字段 | 类型 | 说明 |
|---|---|---|
| `code` | string | 访问码 |
| `items` | array | 快捷方式列表，上传前经过客户端清洗 |
| `enabled` | bool | 是否开启共享 |

成功响应，`HTTP 200`：

```json
{
  "enabled": true,
  "items": [
    {
      "name": "示例站点",
      "url": "https://example.com"
    }
  ]
}
```

客户端解析：

- `enabled` 缺失时使用本次上传的值
- `items` 缺失时按空数组处理

非 `200` 或异常时返回：

```json
{
  "ok": false,
  "status": "<HTTP 状态码>"
}
```

curl 示例：

```bash
curl -X POST 'http://127.0.0.1:7863/shortcuts' \
  -H 'Content-Type: application/json' \
  -d '{
    "code": "your-access-code",
    "items": [{"name":"示例站点","url":"https://example.com"}],
    "enabled": true
  }'
```

---

## 6. 更新接口

### 6.1 检查客户端版本

```http
POST {base}/client/version
Content-Type: application/json
```

请求体：

```json
{
  "code": "your-access-code"
}
```

成功响应，`HTTP 200`：

```json
{
  "version": "1.0.25",
  "url": "/download/ShijiangPet_1.0.25.exe",
  "sha256": "abcdef..."
}
```

响应字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `version` | string | 最新客户端版本 |
| `url` | string | 更新包地址；绝对 URL 或相对 `base` 的路径 |
| `sha256` | string | 更新包 SHA-256 校验值 |

客户端只有当以下条件全部满足时才认为有更新：

- `version` 非空
- `url` 非空
- `version > 1.0.24`

非 `200` 或异常时静默忽略。

---

### 6.2 下载更新包

```http
GET <url>
```

URL 解析规则：

- 如果 `url` 以 `http` 开头，直接请求该 URL
- 否则请求 `{base}{url}`

请求参数：

```text
stream = true
timeout = 600
```

下载保存位置：

```text
%TEMP%\ShijiangUpdate.exe
```

下载完成后：

1. 计算文件 SHA-256
2. 与 `/client/version` 返回的 `sha256` 比较
3. 校验通过后启动更新程序并退出客户端

---

## 7. 聊天媒体接口

聊天响应中的 `media` 数组支持以下对象形式。

### 7.1 本地路径媒体

```json
{
  "path": "C:\\path\\to\\image.png"
}
```

客户端会检查该路径是否为文件，是则直接渲染。

### 7.2 本地贴纸

```json
{
  "type": "sticker",
  "name": "开心"
}
```

客户端会在本地贴纸目录中查找同名图片或动图。

### 7.3 网络图片 / 动图

```json
{
  "url": "/media/abc.gif"
}
```

URL 解析规则：

- 如果 `url` 以 `http` 开头，直接请求
- 否则请求 `{base}{url}`

请求：

```http
GET <resolved_url>
```

超时：30 秒。

客户端根据响应内容自动识别 PNG/JPEG/GIF 等图片格式并渲染。

---

## 8. 通用状态码

| 状态码 | 含义 | 客户端处理 |
|---|---|---|
| `200` | 成功 | 按接口解析 JSON 或媒体内容 |
| `401` | 访问码无效或失效 | 聊天接口提示；主动消息静默忽略 |
| `429` | 达到每日限制 | 聊天接口提示；主动消息静默忽略 |
| 其他 | 未定义 | 多数接口静默失败或显示连接错误 |

---

## 9. 安全说明

- 默认服务地址是明文 `http://127.0.0.1:7863`
- 访问码 `code` 在请求体中明文出现
- 唯一例外是 `GET /shortcuts`，访问码放在 `X-Access-Code` 请求头中
- 未发现请求签名、时间戳校验、nonce 或载荷加密
- 若服务端部署在公网，应考虑 HTTPS、访问码轮换和限流策略

---

## 10. 逆向分析来源

关键静态分析产物：

```text
analysis/extracted/client__ShijiangPet.exe
analysis/client_extracted/deskpet.pyc
analysis/client_extracted/deskpet_dis.txt
analysis/client_extracted/deskpet_consts.txt
analysis/client_extracted/pyz_toc_preview.txt
analysis/extracted/installer_wizard_dis.txt
```

核心函数：

```text
load_net
save_net
fetch_shared_shortcuts
push_shared_shortcuts
Worker.run
WorkerImage.run
WorkerProactive.run
WorkerUpdateCheck.run
WorkerUpdateDownload.run
MiniChat.media_widget_url
Pet._check_access
Pet.open_connection_settings/on_ok
```
