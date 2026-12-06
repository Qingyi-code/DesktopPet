# 生成主题入库化 设计（短）

日期：2026-12-06
状态：已与需求方确认

## 意图

生成主题从"覆盖当前配色"改为"命名后入库并立即应用"；删除"将当前配色保存到主题库"按钮及其附带的脏状态（themeDirty）UI；移除主题页顶部操作提示条。

## 目标 / 非目标

目标：
1. 生成对话框新增"主题名称"必填输入；按钮改为「添加到主题库」：按草稿种子/风格/对比度生成明暗两套配色 → 以名称入库 → 立即应用 → 关闭对话框。
2. 删除主题页底部的「将当前配色保存到主题库」按钮与命名表单。
3. themeDirty 退出 UI：卡片"未保存"角标、切换/导入前"未保存修改"确认全部移除；`deleteTheme` 删除使用中的主题时直接回到默认主题配色（不再保留旧色等另存）。
4. 顶部提示条（`ThemePane.vue` 的 notice，"已按新种子重新生成"/"保存失败：…"那条）删除：成功静默（卡片高亮/新卡片出现即反馈），失败就地显示——对话框内错误在对话框里，导入等罕见失败用 `window.alert` 兜底。

非目标：
- 明暗模式、主题卡右键菜单（删除/导出）、导入流程的语义不变。
- `themeDirty/currentTheme` 设置字段本身保留（`applyTheme` 等运行时仍写 currentTheme 快照），只是不再进 UI。

## 方案取舍

- 名称校验放 `library.ts`（与旧 `saveCurrent` 一致：空名/重名），对话框只展示返回的错误——查重规则单点维护。
- 生成入库用新函数 `addGeneratedTheme(general, source, name, builtin)`，而不是拼 `regenerateTheme + saveCurrent`：后两者都以"覆盖当前主题"为前提，改拼会残留脏状态语义。
- 因此全死的库函数一并删除：`regenerateTheme / saveCurrent / updateShape / resetShape`（UI 已无调用），测试同步调整。
- 成功提示静默而非挪到别处：系统保存对话框/卡片高亮本身就是确认；失败用 alert 兜底（项目已用 window.confirm）。

## 设计要点

- `addGeneratedTheme(general, source, name, builtin): { general: General; error?: string }`：trim 名称；空 → `名称不能为空`；与现有条目或内置名重名 → `已有同名主题：${name}`；否则 `generateColors(source, 'light'|'dark')` 生成配色、id 用 `nextCustomId`、shape 取内置打底，追加进库并应用（themeId 指向新条目、currentTheme 为 effectiveOf 快照）。
- `deleteTheme(general, id, builtin)`：删除使用中的主题时经 `applyTheme(..., BUILTIN_ID, builtin)` 回默认配色。
- `ThemeGenerateDialog` props 变为 `{ source, submit }`（去掉 themeDirty 与覆盖确认），`submit(source, name): Promise<string | null>`，返回 null 才关闭；名称输入与错误就地渲染。
- `ThemePane`：删 notice/保存按钮/保存表单/`isDirty`/脏确认；`ThemeCard` 删 dirty prop 与角标。
