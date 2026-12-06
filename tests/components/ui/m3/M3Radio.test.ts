import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import M3Radio from '../../../../src/components/ui/m3/M3Radio.vue'

it('radio 用 id + label[for]，并显式 aria-label', async () => {
  const html = await renderToString(
    h(
      M3Radio,
      {
        id: 'close-hide',
        name: 'close-panel',
        value: 'hide',
        modelValue: 'hide',
        ariaLabel: '隐藏',
      },
      () => '隐藏'
    )
  )
  expect(html).toContain('id="close-hide"')
  expect(html).toContain('aria-label="隐藏"')
  // Vue SSR 会在 slot 文本外包注释标记，只锁 for 指向与可见文案
  expect(html).toContain('<label for="close-hide"')
  expect(html).toContain('隐藏')
})
