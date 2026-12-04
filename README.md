# DesktopPet

桌面宠物 + 可插拔卡片面板。宠物常驻桌面，面板用网格承载插件卡片；主题、宠物缩放、插件启停都在设置页里即时生效。

## 安装

三平台的安装包、未签名包的打开方式和已知限制见 [docs/install.md](docs/install.md)。

当前版本未签名、未公证。macOS 首次打开可能被 Gatekeeper 拦住，Windows 可能触发 SmartScreen，具体绕过命令以安装说明为准。

## 开发

需要 Node.js、pnpm、Rust stable 与 Tauri 2 的平台依赖。

```bash
pnpm install
pnpm tauri dev
```

常用检查：

```bash
pnpm test
npx vue-tsc --noEmit
cargo test --manifest-path src-tauri/Cargo.toml
```

打包：

```bash
pnpm tauri build
```

产物在 `src-tauri/target/release/bundle/`。

## 数据目录

应用 identifier 为 `com.qingyi.desktoppet`，数据位于系统 appData 下的同名目录（macOS 为 `~/Library/Application Support/com.qingyi.desktoppet/`）。从旧 identifier 升级不会自动迁移设置、布局和插件数据。

## 许可

MIT，见 [LICENSE](LICENSE)。
