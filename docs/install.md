# 安装 DesktopPet

当前发布包未签名、未公证。首次打开遇到系统拦截时按对应平台处理；不要去下载来源不明的“已签名”重打包。

应用 identifier 为 `com.qingyi.desktoppet`。从旧版本升级会使用新的 appData 目录，设置、布局和插件数据不会自动迁移。

## macOS

产物：

- Apple Silicon：`DesktopPet_<version>_aarch64.dmg`
- Intel：`DesktopPet_<version>_x64.dmg`

首次打开被 Gatekeeper 拦住时，先把应用拖进 `/Applications`，然后执行：

```bash
xattr -dr com.apple.quarantine /Applications/DesktopPet.app
open /Applications/DesktopPet.app
```

也可以右键应用 →“打开”→ 在弹窗里再次确认“打开”。

已知限制：

- 未签名、无公证，系统可能持续提示来源不明。
- 数据目录为 `~/Library/Application Support/com.qingyi.desktoppet/`；旧 identifier 的目录不会自动迁移。
- 宠物音频相关服务尚未落地，暂不可用。

## Windows

产物：`DesktopPet_<version>_x64-setup.exe`。

SmartScreen 拦截时：

1. 点“更多信息”。
2. 点“仍要运行”。

安装包依赖 WebView2 运行时。Windows 11 通常自带；Windows 10 若缺失，请先安装 Microsoft Edge WebView2 Runtime。

已知限制：

- 未签名，SmartScreen 会提示未知发布者。
- 数据目录为 `%APPDATA%\com.qingyi.desktoppet\`。
- 宠物音频相关服务尚未落地，暂不可用。

## Linux

产物：`.AppImage` 或 `.deb`。

Debian / Ubuntu 依赖：

```bash
sudo apt-get update
sudo apt-get install -y libwebkit2gtk-4.1-0 libgtk-3-0 libayatana-appindicator3-1
```

Fedora 依赖：

```bash
sudo dnf install -y webkit2gtk4.1 gtk3 libayatana-appindicator-gtk3
```

AppImage：

```bash
chmod +x DesktopPet_<version>_amd64.AppImage
./DesktopPet_<version>_amd64.AppImage
```

deb：

```bash
sudo apt-get install -y ./DesktopPet_<version>_amd64.deb
```

已知限制：

- 托盘在 GNOME 上可能需要安装 AppIndicator 扩展。
- 部分窗口管理器不尊重置顶或点击穿透。
- 宠物音频相关服务尚未落地，暂不可用。
- 数据目录位于 `~/.local/share/com.qingyi.desktoppet/`（具体以桌面环境为准）。

## 从源码构建

需要 Node.js、pnpm、Rust stable，以及 Tauri 2 对应平台的前置依赖（见 Tauri 官方 prerequisites）。

```bash
pnpm install
pnpm test
pnpm tauri build
```

构建产物在 `src-tauri/target/release/bundle/`。只打 macOS `.app` 时：

```bash
pnpm tauri build --bundles app
```

产物为 `src-tauri/target/release/bundle/macos/DesktopPet.app`。
