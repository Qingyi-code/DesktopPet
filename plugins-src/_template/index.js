import { createApp } from 'vue'
import App from './App.vue'

// 新建插件时改三处：manifest.json 的 id / name / cards[].id，
// 以及这里的 CARD_ID（必须与 cards[].id 完全一致，否则卡片挂不出来）
const CARD_ID = 'hello'

// 卡片挂在 Shadow DOM 里，样式必须自己塞进去；这里写的是全局生效前的最后一道样式表
const STYLE = `
.tpl-host { height: 100%; }
.tpl {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 10px; height: 100%; box-sizing: border-box; cursor: default;
  color: var(--md-sys-color-on-surface); font-family: inherit;
}
.tpl-title { margin: 0; font-size: var(--dp-font-sm); color: var(--md-sys-color-on-surface-variant); }
.tpl-btn {
  border: 0; border-radius: 10px; padding: 7px 14px; cursor: pointer;
  font: inherit; font-size: var(--dp-font-sm);
  background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary);
}
`

const card = {
  mount(el) {
    const style = document.createElement('style')
    style.textContent = STYLE

    // createApp().mount() 会清空容器，所以先给 Vue 一个自己的挂载点
    const host = document.createElement('div')
    host.className = 'tpl-host'
    el.append(style, host)

    const app = createApp(App)
    app.mount(host)

    // 卸载时一定要停掉定时器、取消订阅，否则卡片删了还在后台跑
    return () => {
      app.unmount()
      style.remove()
      host.remove()
    }
  },
}

export function activate(ctx) {
  ctx.registerCard(CARD_ID, card)
}
