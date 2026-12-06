# 计时器集合插件 · 简短设计

日期：2026-12-05

## 意图

`plugins-src/stopwatch` 现在是一张 Vue 秒表卡，manifest 同时开放 2×2 和 3×3，没有倒计时。把它改成一组计时器：同一插件提供两张独立的 2×2 卡片——倒计时、秒表。倒计时支持自定义分钟数，并在归零时调用宿主通知服务。插件 id 不变，避免影响已有安装路径和文档。

## 决定

- **清单**：`contributes.cards` 声明两张卡，id 分别为 `stopwatch`（保留原有）与 `countdown`；每张只有一个档位 `{ id: "small", w: 2, h: 2 }`，`defaultSize: "small"`。插件显示名改为“计时器”，id 仍为 `com.desktoppet.stopwatch`。
- **入口**：`index.js` 保留现有 Shadow DOM 挂载范式，抽一个共享挂载函数注册两个组件；样式统一用 `.tm-` 前缀，避免两张卡互相污染。`App.vue` 继续承载秒表，行为不变；新增 `Countdown.vue` 承载倒计时。
- **倒计时交互**：默认 5 分钟。卡片顶部是分钟数输入框（1–99 的整数），中间是 `MM:SS` 剩余时间，底部是“开始/暂停”和“重置”。仅停止态可改时长，改动即重置倒计时；运行中禁用输入框。2×2 内容区按百分比/弹性布局，不写死像素宽度。
- **计时基准**：用 `Date.now()` 记录 deadline，每 31ms 计算剩余时间，暂停时保存剩余毫秒，避免累积漂移；到 0 时只通知一次，重新开始同一时长会重新武装。`onBeforeUnmount` 清理 interval。
- **持久化**：时长通过 `ctx.services.storage.get/set('durationMinutes')` 按实例保存；读取失败或非 1–99 整数时回落到 5。不保存运行态、不跨重启恢复倒计时。
- **通知**：归零时调用 `ctx.services.notify({ title: '倒计时结束', body: `${durationMinutes} 分钟倒计时结束` })`， Promise 失败用 `.catch(() => undefined)` 吞掉，不阻塞卡片；不额外调用 `pet.say`，也不在卡内弹提示。
- **纯逻辑**：`time.js` 保留 `formatElapsed`，新增 `formatCountdown(ms)`（`MM:SS`，负数按 0，分钟不封顶）与 `clampDurationMinutes(value)`（非法值回落到 5，合法整数钳到 1–99）。两者纳入 `time.test.js`。
- **构建与安装**：`npx vite build --config plugins-src/stopwatch/vite.config.js`，把 `dist/index.js` 和 `dist/manifest.json` 复制到 `plugins/com.desktoppet.stopwatch/`。在顶层 `docs/plugin-guide.md` 里出现一次 `com.desktoppet.stopwatch`，避免新增 `plugin-docs.test.ts` 失败（该测试当前已因 `notes-vue` 失败，不扩大问题）。
- **非目标**：多实例/具名计时器、声音提醒、宠物说话、3×3 档位、快捷键、独立窗口、运行态跨重启恢复。

## 留给实现者的

- 2×2 里的具体字号、间距和输入框宽度；只要内容区约 190×190 下不溢出即可。
- 通知正文的文案可微调，但须包含时长且不超过 500 字符。
- 仓库没有组件测试设施：倒计时交互靠纯函数单测、构建通过和手动冒烟验证；计划中列出冒烟清单。
