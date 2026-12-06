import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import PanelPane from './PanelPane.vue'
import { DEFAULT_SETTINGS } from '../../services/settings'

it('面板外观四件套在功能面板页', async () => {
  const html = await renderToString(
    createSSRApp({
      render: () => h(PanelPane, { settings: DEFAULT_SETTINGS, apply: async () => {} }),
    })
  )
  expect(html).toContain('背景')
  expect(html).toContain('模糊度')
  expect(html).toContain('卡片背景透明度')
  expect(html).toContain('列数')
  expect(html).toContain('卡片标题')
})
