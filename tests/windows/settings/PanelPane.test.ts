import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import PanelPane from '../../../src/windows/settings/PanelPane.vue'
import { DEFAULT_SETTINGS } from '../../../src/services/settings'

function render(): Promise<string> {
  return renderToString(
    createSSRApp({
      render: () => h(PanelPane, { settings: DEFAULT_SETTINGS, apply: async () => {} }),
    })
  )
}

it('面板外观四件套在功能面板页', async () => {
  const html = await render()
  expect(html).toContain('背景')
  expect(html).toContain('模糊度')
  expect(html).toContain('卡片背景透明度')
  expect(html).toContain('列数')
  expect(html).toContain('卡片标题')
})

it('分为背景/卡片设置/布局设置三节', async () => {
  const html = await render()
  expect(html).toContain('卡片设置')
  expect(html).toContain('布局设置')
  expect(html).not.toContain('外观')
})

it('卡片设置含卡片圆角滑杆', async () => {
  const html = await render()
  expect(html).toContain('卡片圆角')
  expect(html).toContain('max="24"')
  expect(html).toContain('value="14"')
})

it('背景模式改为 chip 且保留图片预览条件渲染', async () => {
  const html = await render()
  expect(html).toContain('跟随主题')
  expect(html).toContain('自定义图片')
  expect(html.match(/<md-filter-chip/g)).toHaveLength(2)
  expect(html).not.toContain('<md-radio')
})
