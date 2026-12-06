import { createApp } from 'vue'
import App from './App.vue'

const CARD_ID = 'weather'

// 卡片挂在 Shadow DOM 里，样式自己塞进去才只作用于这张卡；
// 颜色全部走主题 token，跟应用明暗主题自动联动
const STYLE = `
.wx-host { height: 100%; }
.wx {
  display: flex; flex-direction: column; justify-content: space-between;
  height: 100%; box-sizing: border-box; gap: 6px;
  color: var(--md-sys-color-on-surface); font-family: inherit; user-select: none; cursor: default;
}
.wx-top { display: flex; align-items: center; gap: 5px; min-height: 16px; }
.wx-city {
  font-size: 14px; font-weight: 600; line-height: 1.2; color: inherit; cursor: pointer;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.wx-arrow { width: 11px; height: 11px; flex: none; fill: currentColor; }
.wx-refresh {
  margin-left: auto; border: 0; padding: 2px; background: none; cursor: pointer;
  color: var(--md-sys-color-on-surface-variant); display: flex;
}
.wx-refresh:hover { color: var(--md-sys-color-primary); }
.wx-refresh:disabled { cursor: default; }
/* 查询中：文字提示换成刷新按钮自转 */
.wx-refresh.wx-spin { color: var(--md-sys-color-primary); }
.wx-refresh.wx-spin svg { animation: wx-rotate 0.8s linear infinite; }
@keyframes wx-rotate {
  to { transform: rotate(360deg); }
}
.wx-refresh svg { width: 13px; height: 13px; stroke: currentColor; fill: none; }
.wx-temp {
  font-size: 44px; font-weight: 300; line-height: 1; margin-left: -3px;
  font-variant-numeric: tabular-nums; letter-spacing: 1px; color: inherit;
}
.wx-svg { width: 38px; height: 38px; color: var(--md-sys-color-primary); }
.wx-cond { font-size: 13px; line-height: 1.2; color: var(--md-sys-color-on-surface-variant); }
.wx-foot { display: flex; gap: 14px; align-items: flex-end; }
.wx-hl { display: flex; align-items: center; gap: 4px; font-size: 16px; font-weight: 500; font-variant-numeric: tabular-nums; color: inherit; }
.wx-tag {
  font-style: normal; font-weight: 600; display: inline-flex; flex-direction: column;
  font-size: 9px; line-height: 1.05; color: var(--md-sys-color-on-surface-variant); text-align: center;
}
.wx-note { margin: 0; font-size: 10px; color: var(--md-sys-color-on-surface-variant); }
.wx-form { display: flex; gap: 6px; }
.wx-input {
  flex: 1; min-width: 0; border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: 8px; padding: 6px 8px;
  font: inherit; font-size: 12px;
  background: var(--md-sys-color-surface-container-lowest); color: var(--md-sys-color-on-surface);
}
.wx-input::placeholder { color: var(--md-sys-color-on-surface-variant); }
.wx-btn {
  border: 0; border-radius: 8px; padding: 6px 10px; cursor: pointer;
  font: inherit; font-size: 12px;
  background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary);
}
.wx-btn:disabled { opacity: 0.5; cursor: default; }
`

const weatherCard = {
  mount(el, ctx) {
    const style = document.createElement('style')
    style.textContent = STYLE

    // createApp().mount() 会清空容器，所以先给 Vue 一个自己的挂载点
    const host = document.createElement('div')
    host.className = 'wx-host'
    el.append(style, host)

    const app = createApp(App, { ctx })
    app.mount(host)

    // 卸载时 App 的 onBeforeUnmount 会停掉定时器并中止在途请求
    return () => {
      app.unmount()
      style.remove()
      host.remove()
    }
  },
}

export function activate(ctx) {
  ctx.registerCard(CARD_ID, weatherCard)
  ctx.log.info('天气 Vue 已激活')
}
