import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import App from './App.vue'
import Countdown from './Countdown.vue'

const ctxStub = {
  services: {
    storage: { get: async () => undefined, set: async () => {} },
    notify: async () => true,
  },
}

it('秒表按钮使用 MWC 组件', async () => {
  const html = await renderToString(createSSRApp({ render: () => h(App, { ctx: ctxStub }) }))
  expect(html).toContain('<md-filled-button')
  expect(html).toContain('<md-outlined-button')
  expect(html).not.toContain('class="tm-btn"')
})

it('倒计时按钮使用 MWC 组件且保留手搓数字输入', async () => {
  const html = await renderToString(createSSRApp({ render: () => h(Countdown, { ctx: ctxStub }) }))
  expect(html).toContain('<md-filled-button')
  expect(html).toContain('<md-outlined-button')
  expect(html).toContain('class="tm-field"')
  expect(html).not.toContain('class="tm-btn')
})
