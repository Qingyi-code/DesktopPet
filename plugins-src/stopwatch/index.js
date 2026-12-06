import { createApp } from 'vue'
import App from './App.vue'
import Countdown from './Countdown.vue'

// 卡片挂在 Shadow DOM 里，样式自己塞进去才只作用于这张卡
const STYLE = `
.tm-host { height: 100%; }
.tm {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 8px; height: 100%; box-sizing: border-box; cursor: default;
  color: var(--md-sys-color-on-surface); font-family: inherit;
}
.tm-time {
  font-size: 32px; font-weight: 600; letter-spacing: 0.5px;
  font-variant-numeric: tabular-nums;
}
.tm-duration { display: flex; align-items: center; gap: 4px; font-size: var(--dp-font-sm); }
.tm-field {
  width: 52px; padding: 2px 4px; box-sizing: border-box;
  border: 0; border-radius: 8px; text-align: center;
  font: inherit; font-size: var(--dp-font-sm);
  color: var(--md-sys-color-on-surface);
  background: var(--md-sys-color-surface-container-high);
}
.tm-actions { display: flex; gap: 8px; }
.tm-btn {
  border: 0; border-radius: 10px; padding: 7px 14px; cursor: pointer;
  font: inherit; font-size: var(--dp-font-sm);
  background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary);
}
.tm-btn.secondary {
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface);
}
.tm-btn:disabled {
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant); cursor: default;
}
`

function mountCard(Component) {
  return {
    mount(el, ctx) {
      const style = document.createElement('style')
      style.textContent = STYLE

      // createApp().mount() 会清空容器，所以先给 Vue 一个自己的挂载点
      const host = document.createElement('div')
      host.className = 'tm-host'
      el.append(style, host)

      const app = createApp(Component, { ctx })
      app.mount(host)

      return () => {
        app.unmount()
        style.remove()
        host.remove()
      }
    },
  }
}

export function activate(ctx) {
  ctx.registerCard('stopwatch', mountCard(App))
  ctx.registerCard('countdown', mountCard(Countdown))
}
