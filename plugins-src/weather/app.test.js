import { afterAll, expect, it, vi } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import App from './App.vue'

// 旧手写版的 visibleBlocks 断言由这里的 SSR 结构断言接替：
// 表单态只留输入，数据态只留天气内容。
vi.stubGlobal('fetch', async () => {
  throw new Error('测试离线')
})
afterAll(() => {
  vi.unstubAllGlobals()
})

function ctxStub(storage) {
  return {
    log: { warn: () => {}, info: () => {} },
    services: { storage, notify: async () => true },
  }
}

const emptyCtx = ctxStub({ get: async () => undefined, set: async () => {} })
const savedCtx = ctxStub({
  get: async (key) =>
    key === 'city'
      ? { name: '上海', latitude: 31.2304, longitude: 121.4737 }
      : key === 'last'
        ? { cityName: '上海', temperature: 22, code: 0, tmax: 25, tmin: 18, at: 0 }
        : undefined,
  set: async () => {},
})

it('表单态只留输入', async () => {
  const html = await renderToString(createSSRApp({ render: () => h(App, { ctx: emptyCtx }) }))
  expect(html).toContain('md-outlined-text-field')
  expect(html).toContain('确定')
  expect(html).not.toContain('wx-temp')
})

it('数据态只留天气内容', async () => {
  const html = await renderToString(createSSRApp({ render: () => h(App, { ctx: savedCtx }) }))
  expect(html).toContain('wx-temp')
  expect(html).toContain('md-icon-button')
  expect(html).not.toContain('md-outlined-text-field')
})
