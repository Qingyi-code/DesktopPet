import { createApp } from 'vue'
import App from './App.vue'

// 新建插件时改三处：manifest.json 的 id / name / cards[].id，
// 以及这里的 CARD_ID（必须与 cards[].id 完全一致，否则卡片挂不出来）
const CARD_ID = 'note'

// 卡片挂在 Shadow DOM 里，样式必须自己塞进去才只作用于这张卡；
// 字号只用宿主四档 token，颜色全部走主题 token，跟应用明暗主题自动联动
const STYLE = `
.nv-host { height: 100%; }
.nv {
  --nv-rule: var(--dp-color-outline-variant); /* 实色兜底，下一行 color-mix 不被支持时生效 */
  --nv-rule: color-mix(in srgb, var(--dp-color-outline-variant) 50%, transparent);
  display: flex; flex-direction: column; height: 100%; box-sizing: border-box; gap: 2px;
  color: var(--dp-color-on-surface); font-family: inherit;
}
.nv-title {
  margin: 0; padding: 2px 0 6px; border: 0; outline: none; width: 100%;
  background: transparent; font: inherit; font-weight: 600;
  font-size: var(--dp-font-md); line-height: 1.2; text-align: center;
  color: var(--dp-color-on-surface);
  border-bottom: 1px solid var(--dp-color-outline-variant); box-sizing: border-box;
}
.nv-title::placeholder { color: var(--dp-color-on-surface-variant); font-weight: 600; }
/* 横线画在每个 1.5em 瓦片的顶部，网格原点取内容区再下移一行：
   线恰好落在第 k 行与第 k+1 行的行界上，第一行文字上方不会有任何线；
   attachment: local 让横线跟着内容滚动 */
.nv-box {
  flex: 1; width: 100%; min-height: 0; resize: none; border: 0; outline: none;
  background-color: transparent;
  background-image: linear-gradient(var(--nv-rule) 0 1px, transparent 1px);
  background-size: 100% 1.5em;
  background-origin: content-box;
  background-position: 0 1.5em;
  background-attachment: local;
  color: var(--dp-color-on-surface); font: inherit;
  font-size: var(--dp-font-sm); padding: 4px; box-sizing: border-box; line-height: 1.5;
}
.nv-box::placeholder { color: var(--dp-color-on-surface-variant); }
.nv-status {
  margin: 0; min-height: 12px; font-size: var(--dp-font-xs); text-align: right;
  color: var(--dp-color-error);
}
`

const card = {
  mount(el, ctx) {
    const style = document.createElement('style')
    style.textContent = STYLE

    // createApp().mount() 会清空容器，所以先给 Vue 一个自己的挂载点
    const host = document.createElement('div')
    host.className = 'nv-host'
    el.append(style, host)

    const app = createApp(App, { ctx })
    app.mount(host)

    // 卸载时 App 的 onBeforeUnmount 会 flush 未落盘的输入
    return () => {
      app.unmount()
      style.remove()
      host.remove()
    }
  },
}

export function activate(ctx) {
  ctx.registerCard(CARD_ID, card)
  ctx.log.info('随手记 Vue 已激活')
}
