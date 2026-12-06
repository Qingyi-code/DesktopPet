import { expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import PetPane from '../../../src/windows/settings/PetPane.vue'
import { DEFAULT_SETTINGS } from '../../../src/services/settings'

it('宠物页用 M3 控件渲染缩放、间隔与位置', async () => {
  const html = await renderToString(
    createSSRApp({
      render: () => h(PetPane, { settings: DEFAULT_SETTINGS }),
    })
  )
  expect(html.match(/<md-switch/g)).toHaveLength(2)
  expect(html.match(/<md-outlined-text-field/g)?.length).toBeGreaterThanOrEqual(3)
  expect(html.match(/<md-outlined-select/g)).toHaveLength(1)
})
