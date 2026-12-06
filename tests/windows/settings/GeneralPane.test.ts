import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import GeneralPane from '../../../src/windows/settings/GeneralPane.vue'
import { DEFAULT_SETTINGS } from '../../../src/services/settings'

it('通用页用 M3 控件渲染关闭行为与语言', async () => {
  const html = await renderToString(
    createSSRApp({
      render: () => h(GeneralPane, { settings: DEFAULT_SETTINGS }),
    })
  )
  expect(html.match(/<md-filter-chip/g)).toHaveLength(2)
  expect(html).not.toContain('<md-radio')
  expect(html.match(/<md-outlined-select/g)).toHaveLength(1)
  expect(html).not.toContain('dp-select')
})
