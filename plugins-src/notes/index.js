import { createApp } from 'vue'
import App from './App.vue'

// 新建插件时改三处：manifest.json 的 id / name / cards[].id，
// 以及这里的 CARD_ID（必须与 cards[].id 完全一致，否则卡片挂不出来）
const CARD_ID = 'note'

// 卡片挂在 Shadow DOM 里，样式必须自己塞进去；Task 3 定稿完整样式
const STYLE = `
.nv { height: 100%; }
`

const card = {
  mount(el) {
    const style = document.createElement('style')
    style.textContent = STYLE

    // createApp().mount() 会清空容器，所以先给 Vue 一个自己的挂载点
    const host = document.createElement('div')
    host.className = 'nv-host'
    el.append(style, host)

    const app = createApp(App, { ctx: undefined })
    app.mount(host)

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
