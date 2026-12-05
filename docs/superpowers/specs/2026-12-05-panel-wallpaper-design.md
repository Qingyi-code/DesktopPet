# 面板壁纸与毛玻璃卡片 · 简短设计

日期：2026-12-05

## 意图

给功能面板加壁纸：背景可选「跟随主题」（现状）或「自定义图片」。选图后壁纸铺满面板，卡片变为半透明 + 高斯模糊（毛玻璃），壁纸从卡片后透出。目的：个人风格。

## 目标 / 非目标

- 目标：面板背景壁纸、卡片透明度与模糊度可调、调节入口在设置 → 主题 → 「主题设置」。
- 非目标：组件窗口（弹出的大卡片）不接壁纸；不做内置壁纸图库；壁纸不属于主题文件（换主题不影响壁纸）。
- 反目标：不让面板变透明露出桌面（毛玻璃只作用于面板内的壁纸图层）。

## 备选方案

1. **CSS `backdrop-filter` + 面板内壁纸图层（选定）**：壁纸是面板窗口内的背景，卡片对其做模糊。纯 CSS，WKWebView 支持良好，实时可调。
2. macOS 原生窗口毛玻璃（NSVisualEffectView）：模糊的是窗口背后的**桌面**而非壁纸，不符合"卡片后面有一张壁纸"的需求，排除。

## 决定

- 壁纸**独立于主题**，存 `settings.panel`：
  - `background: 'theme' | 'image'`（默认 `'theme'`）
  - `wallpaper: string | null`（`appData/wallpaper/` 下的文件名）
  - `cardBlur: number`（0–40 px，默认 12）
- 「卡片透明度」（`panel.cardOpacity`，0.3–1）设置数据不动，**UI 从"面板"页搬到主题页「主题设置」**，与新滑块放一起；调节用滑块。
- 「跟随主题」模式下滑块照常显示（纯色背景下模糊无视觉效果，不做条件显隐）。
- 选图：Rust 命令 `wallpaper_import` 弹对话框 → 校验大小（≤20 MB）与扩展名 → 拷贝到 `appData/wallpaper/<时间戳>.<ext>` → 删除旧壁纸文件 → 返回新文件名。取消对话框不动现有设置。
- 壁纸通过 asset 协议显示（scope 增加 `$APPDATA/wallpaper/**`）。
- 面板背景实现：`WindowChrome` 的背景改为 `background-color` 保持主题色 + `background-image: var(--dp-panel-bg-image, none)`，由 `PanelWindow.applyPanelSettings` 写变量——图片加载失败时仍有主题色兜底，不会透出桌面。
- 卡片模糊：`CardFrame` 加 `-webkit-backdrop-filter` 与 `backdrop-filter: blur(var(--dp-card-blur, 0px))`。
- 壁纸变更经现有 `SETTINGS_CHANGED_EVENT` 广播实时生效，无需重启。
- **修正（最终审查发现）**：`--dp-panel-bg-image` 的值只能是纯 `url("...")`——`center / cover no-repeat` 是 background 简写专属语法，混进 background-image 长写法会整条失效（IACVT），壁纸永不渲染；位置/尺寸/重复由 `WindowChrome` 静态声明。

## 留给实现者的

- 滑块样式、缩略图预览的具体样式；文件名生成方式（时间戳即可，不引入 uuid 依赖）；模糊曲线是否线性。
