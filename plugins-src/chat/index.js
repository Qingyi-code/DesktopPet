import { createApp } from 'vue'
import App from './App.vue'

const CARD_ID = 'chat'

// 卡片挂在 Shadow DOM 里，样式必须自己塞进去；lib 模式会把 SFC 样式抽成
// dist/style.css，宿主不会加载它，所以所有样式只能写在这一个字符串里。
const STYLE = `
.chat-host { height: 100%; }
.chat-entry {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 6px; height: 100%; box-sizing: border-box; cursor: pointer;
  color: var(--md-sys-color-on-surface); font-family: inherit; text-align: center;
}
.chat-entry:hover .chat-entry-title { color: var(--md-sys-color-primary); }
.chat-entry-icon { font-size: 26px; line-height: 1; }
.chat-entry-title { margin: 0; font-size: var(--dp-font-md); font-weight: 600; }
.chat-entry-hint { margin: 0; font-size: var(--dp-font-xs); color: var(--md-sys-color-on-surface-variant); }
.chat-entry-note { margin: 0; font-size: var(--dp-font-xs); color: var(--md-sys-color-error); }

.chat-shell {
  position: relative; display: flex; height: 100%; box-sizing: border-box;
  color: var(--md-sys-color-on-surface); font-family: inherit;
}
.chat-side {
  width: 220px; flex: none; display: none; flex-direction: column; gap: 8px;
  padding: 10px 8px; box-sizing: border-box; overflow: hidden;
  border-right: 1px solid var(--md-sys-color-outline-variant);
}
/* 开合两个宽段统一由 sideOpen 驱动（is-open），窄段只是初始值不同 */
.chat-side.is-open { display: flex; }
.chat-side-head { display: flex; flex-direction: column; gap: 6px; }
.chat-side-head-row { display: flex; }
.chat-assistant-row { display: flex; align-items: center; gap: 4px; position: relative; }
.chat-assistant-btn {
  flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px;
  border: 1px solid var(--md-sys-color-outline-variant); border-radius: 10px;
  background: transparent; color: inherit; font: inherit; font-size: var(--dp-font-sm);
  padding: 6px 8px; text-align: left; cursor: pointer;
}
.chat-assistant-btn:hover { background: var(--md-sys-color-surface-container-high); }
.chat-assistant-avatar {
  width: 20px; height: 20px; flex: none; border-radius: 50%; overflow: hidden;
  display: flex; align-items: center; justify-content: center;
  background: var(--md-sys-color-surface-container-highest); font-size: 11px;
}
.chat-assistant-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
.chat-assistant-name {
  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.chat-side-close {
  flex: none; width: 28px; height: 28px; border: 0; border-radius: 8px; cursor: pointer;
  background: transparent; color: inherit; font: inherit; padding: 0;
}
.chat-side-close:hover { background: var(--md-sys-color-surface-container-high); }
.chat-assistant-menu {
  position: absolute; top: 100%; left: 0; right: 0; z-index: 4;
  display: flex; flex-direction: column; gap: 2px; padding: 6px;
  border-radius: 10px; background: var(--md-sys-color-surface-container-high);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25); max-height: 240px; overflow-y: auto;
}
.chat-assistant-item {
  display: flex; align-items: center; gap: 8px; padding: 6px 8px;
  border-radius: 8px; cursor: pointer; font-size: var(--dp-font-sm);
}
.chat-assistant-item:hover { background: var(--md-sys-color-surface-container-low); }
.chat-assistant-item.is-active { background: var(--md-sys-color-surface-container-lowest); }
.chat-assistant-count { margin-left: auto; color: var(--md-sys-color-on-surface-variant); font-size: var(--dp-font-xs); }
.chat-assistant-new {
  border: 0; background: transparent; color: inherit; font: inherit;
  font-size: var(--dp-font-sm); padding: 6px 8px; border-radius: 8px;
  text-align: left; cursor: pointer;
}
.chat-assistant-new:hover { background: var(--md-sys-color-surface-container-low); }
.chat-new {
  flex: 1; border: 1px solid var(--md-sys-color-outline-variant); border-radius: 10px;
  background: transparent; color: inherit; font: inherit; font-size: var(--dp-font-sm);
  padding: 8px 10px; text-align: left; cursor: pointer;
}
.chat-new:hover { background: var(--md-sys-color-surface-container-high); }
.chat-new:disabled { opacity: 0.5; cursor: default; }
.chat-side-list {
  flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 2px;
}
.chat-side-item {
  display: flex; align-items: center; gap: 4px; padding: 7px 8px;
  border-radius: 8px; cursor: pointer;
}
.chat-side-item:hover { background: var(--md-sys-color-surface-container-low); }
.chat-side-item.is-active { background: var(--md-sys-color-surface-container-high); }
.chat-side-item-title {
  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: var(--dp-font-sm);
}
.chat-side-item-del {
  flex: none; border: 0; background: transparent; color: inherit; font: inherit;
  padding: 0 2px; cursor: pointer; opacity: 0; white-space: nowrap;
}
.chat-side-item:hover .chat-side-item-del,
.chat-side-item-del.is-armed { opacity: 1; }
.chat-side-item-del.is-armed { color: var(--md-sys-color-error); }
.chat-rename {
  width: 100%; min-width: 0; box-sizing: border-box; font: inherit; font-size: var(--dp-font-sm);
  padding: 2px 4px; border-radius: 6px; outline: none; color: inherit;
  border: 1px solid var(--md-sys-color-primary); background: transparent;
}

.chat-main {
  flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 0 24px;
  box-sizing: border-box;
}
.chat-drawer {
  display: block; position: absolute; top: 8px; left: 8px; z-index: 2;
  width: 32px; height: 32px; border: 0; border-radius: 8px; cursor: pointer;
  background: var(--md-sys-color-surface-container-high); color: inherit; font: inherit;
}
.chat-log {
  flex: 1; min-height: 0; overflow-y: auto; width: 100%; max-width: 640px; margin: 0 auto;
  display: flex; flex-direction: column; gap: 14px; padding: 18px 0 8px; box-sizing: border-box;
}
.chat-empty {
  margin: auto; font-size: var(--dp-font-md); color: var(--md-sys-color-on-surface-variant);
}
.chat-row { display: flex; }
.chat-row.is-user { justify-content: flex-end; }
.chat-bubble {
  max-width: 82%; padding: 10px 14px; border-radius: 16px; white-space: pre-wrap;
  word-break: break-word; font-size: var(--dp-font-md); line-height: 1.7;
  background: var(--md-sys-color-surface-container-high);
}
.chat-row.is-user .chat-bubble { background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
.chat-row.is-assistant .chat-bubble {
  max-width: 100%; padding: 2px 0; background: transparent; color: inherit;
}
.chat-bubble.is-error {
  background: transparent; border: 1px solid var(--md-sys-color-error); color: var(--md-sys-color-error);
}
.chat-bubble.is-streaming::after { content: '▍'; animation: chat-blink 1s steps(1) infinite; }
@keyframes chat-blink { 50% { opacity: 0; } }

.chat-hint, .chat-compose, .chat-foot {
  width: 100%; max-width: 640px; margin: 0 auto; box-sizing: border-box;
}
.chat-hint { font-size: var(--dp-font-xs); color: var(--md-sys-color-on-surface-variant); padding-bottom: 6px; }
.chat-llm-bar {
  width: 100%; max-width: 640px; margin: 0 auto 6px; display: flex;
  align-items: center; gap: 10px; flex-wrap: wrap;
  font-size: var(--dp-font-xs); color: var(--md-sys-color-on-surface-variant);
}
.chat-llm-bar label { display: flex; align-items: center; gap: 4px; }
.chat-llm-select {
  height: 26px; max-width: 160px; border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: 6px; background: transparent; color: inherit; font: inherit;
  font-size: var(--dp-font-xs); padding: 0 4px;
}
.chat-llm-select:disabled { opacity: 0.55; }
.chat-compose {
  display: flex; flex-direction: column; gap: 6px; padding: 8px;
  border-radius: 18px; background: var(--md-sys-color-surface-container-high);
}
.chat-compose-row { display: flex; align-items: flex-end; gap: 8px; }
.chat-plus {
  flex: none; width: 36px; height: 36px; border-radius: 50%; cursor: pointer;
  border: 1px solid var(--md-sys-color-outline-variant); background: transparent;
  color: var(--md-sys-color-on-surface-variant); font: inherit; font-size: 18px; line-height: 1;
}
.chat-plus:disabled { opacity: 0.45; cursor: default; }
.chat-attach-strip { display: flex; gap: 8px; flex-wrap: wrap; padding: 2px 2px 0; }
.chat-attach {
  position: relative; width: 64px; height: 64px; border-radius: 10px; overflow: hidden;
  background: var(--md-sys-color-surface-container-highest);
}
.chat-attach img { width: 100%; height: 100%; object-fit: cover; display: block; }
.chat-attach-del {
  position: absolute; top: 2px; right: 2px; width: 18px; height: 18px; padding: 0;
  border: 0; border-radius: 50%; cursor: pointer; font: inherit; font-size: 11px; line-height: 1;
  background: var(--md-sys-color-on-surface); color: var(--md-sys-color-surface);
}
.chat-thumbs { display: flex; gap: 8px; flex-wrap: wrap; }
.chat-thumb {
  width: 104px; height: 104px; padding: 0; border: 0; border-radius: 10px; overflow: hidden;
  cursor: zoom-in; background: var(--md-sys-color-surface-container-highest);
}
.chat-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.chat-text { white-space: pre-wrap; }
.chat-lightbox {
  position: fixed; inset: 0; z-index: 10; display: flex; align-items: center;
  justify-content: center; padding: 24px; cursor: zoom-out;
  background: rgba(0, 0, 0, 0.72);
}
.chat-lightbox[hidden] { display: none; }
.chat-lightbox img { max-width: 100%; max-height: 100%; border-radius: 8px; }

.chat-assistant-panel {
  position: fixed; inset: 0; z-index: 10; display: flex; align-items: center;
  justify-content: center; padding: 24px; cursor: default;
  background: rgba(0, 0, 0, 0.72);
}
.chat-assistant-card {
  width: min(480px, 92%); max-height: 86%; overflow-y: auto; box-sizing: border-box;
  display: flex; flex-direction: column; gap: 12px; padding: 16px;
  border-radius: 14px; background: var(--md-sys-color-surface); color: var(--md-sys-color-on-surface);
}
.chat-assistant-card-head {
  display: flex; align-items: center; justify-content: space-between;
  font-size: var(--dp-font-md); font-weight: 600;
}
.chat-assistant-card-close {
  width: 28px; height: 28px; border: 0; border-radius: 8px; cursor: pointer;
  background: transparent; color: inherit; font: inherit; padding: 0;
}
.chat-assistant-card-close:hover { background: var(--md-sys-color-surface-container-high); }
.chat-assistant-rows { display: flex; flex-direction: column; gap: 4px; }
.chat-assistant-manage-row {
  display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px;
}
.chat-assistant-manage-row:hover { background: var(--md-sys-color-surface-container-low); }
.chat-assistant-avatar.is-lg { width: 32px; height: 32px; font-size: 14px; }
.chat-assistant-avatar.is-xl { width: 64px; height: 64px; font-size: 24px; }
.chat-assistant-edit {
  flex: none; border: 0; background: transparent; color: inherit; font: inherit;
  font-size: var(--dp-font-sm); cursor: pointer; padding: 4px 6px; border-radius: 6px;
}
.chat-assistant-edit:hover { background: var(--md-sys-color-surface-container-high); }
.chat-side-item-del.is-visible { opacity: 1; }
.chat-assistant-form { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.chat-assistant-upload {
  border: 1px solid var(--md-sys-color-outline-variant); border-radius: 8px;
  background: transparent; color: inherit; font: inherit; font-size: var(--dp-font-sm);
  padding: 5px 10px; cursor: pointer;
}
.chat-assistant-upload:hover { background: var(--md-sys-color-surface-container-high); }
.chat-prompt {
  width: 100%; box-sizing: border-box; resize: vertical; min-height: 80px;
  border: 1px solid var(--md-sys-color-outline-variant); border-radius: 8px;
  background: transparent; color: inherit; font: inherit; font-size: var(--dp-font-sm);
  line-height: 1.6; padding: 8px; outline: none;
}
.chat-assistant-form-actions { display: flex; align-items: center; gap: 8px; width: 100%; }
.chat-assistant-form-error {
  color: var(--md-sys-color-error); font-size: var(--dp-font-xs);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.chat-btn.is-wide { width: auto; padding: 0 18px; border-radius: 10px; }
.chat-input {
  flex: 1; min-width: 0; min-height: 32px; max-height: 120px; resize: none;
  border: 0; background: transparent; color: inherit; font: inherit;
  font-size: var(--dp-font-md); line-height: 1.6; padding: 6px 4px; outline: none;
}
.chat-input::placeholder { color: var(--md-sys-color-on-surface-variant); }
.chat-btn {
  flex: none; width: 36px; height: 36px; border: 0; border-radius: 50%; cursor: pointer;
  font: inherit; font-size: var(--dp-font-md); font-weight: 600;
  background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary);
}
.chat-btn:disabled {
  background: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface-variant); cursor: default;
}
.chat-btn.is-stop { background: var(--md-sys-color-on-surface); color: var(--md-sys-color-surface); }

.chat-foot {
  display: flex; justify-content: space-between; align-items: center; gap: 12px;
  padding: 8px 0 10px; font-size: var(--dp-font-xs); color: var(--md-sys-color-on-surface-variant);
}
.chat-clear {
  border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; padding: 0;
}
.chat-clear:hover, .chat-clear.is-armed { color: var(--md-sys-color-error); }
.chat-count { margin-left: auto; }
.chat-notice { color: var(--md-sys-color-error); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

@media (max-width: 759px) {
  .chat-side {
    position: absolute; top: 0; bottom: 0; left: 0; z-index: 3;
    background: var(--md-sys-color-surface);
  }
  .chat-main { padding-top: 40px; }
}
`

const chatCard = {
  mount(el, ctx) {
    const style = document.createElement('style')
    style.textContent = STYLE

    // createApp().mount() 会清空容器，所以先给 Vue 一个自己的挂载点
    const host = document.createElement('div')
    host.className = 'chat-host'
    el.append(style, host)

    const app = createApp(App, { ctx })
    app.mount(host)

    // 卸载时 App 的 onBeforeUnmount 会停流、删未发送附件、摘掉文档级监听
    return () => {
      app.unmount()
      style.remove()
      host.remove()
    }
  },
}

export function activate(ctx) {
  ctx.registerCard(CARD_ID, chatCard)
  ctx.log.info('聊天已激活')
}
