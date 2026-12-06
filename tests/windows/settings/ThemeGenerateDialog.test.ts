// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ThemeGenerateDialog from '../../../src/windows/settings/ThemeGenerateDialog.vue'
import type { ThemeSource } from '../../../src/theme/types'

const source: ThemeSource = { seed: '#0B57D0', variant: 'tonalSpot', contrast: 0 }

function render(src: ThemeSource): Promise<string> {
  return renderToString(
    createSSR(src)
  )
}

function createSSR(src: ThemeSource) {
  return createApp({
    render: () =>
      h(ThemeGenerateDialog, {
        source: src,
        submit: async () => null,
        close: () => {},
      }),
  })
}

it('从当前主题 source 初始化底稿', async () => {
  const html = await render(source)
  expect(html).toContain('种子色')
  expect(html).toContain('value="#0B57D0"')
})

it('换主题重开不残留上次草稿', async () => {
  const html = await render({ seed: '#2E6B45', variant: 'vibrant', contrast: 1 })
  expect(html).toContain('value="#2E6B45"')
  expect(html).not.toContain('#0B57D0')
})

it('提供名称输入与入库按钮', async () => {
  const html = await render(source)
  expect(html).toContain('主题名称')
  expect(html).toContain('添加到主题库')
  expect(html).not.toContain('重新生成')
})

it('提交失败留在对话框并就地显示错误，成功才关闭', async () => {
  const container = document.createElement('div')
  let submitCalls = 0
  let closed = false
  const app = createApp({
    render: () =>
      h(ThemeGenerateDialog, {
        source,
        submit: async () => {
          submitCalls += 1
          return submitCalls === 1 ? '已有同名主题：我的主题' : null
        },
        close: () => {
          closed = true
        },
      }),
  })
  app.mount(container)
  const button = [...container.querySelectorAll('md-filled-button')][0] as HTMLElement
  button.dispatchEvent(new Event('click', { bubbles: true }))
  await nextTick()
  await nextTick()
  expect(container.textContent).toContain('已有同名主题：我的主题')
  expect(closed).toBe(false)

  button.dispatchEvent(new Event('click', { bubbles: true }))
  await nextTick()
  await nextTick()
  expect(closed).toBe(true)
})
