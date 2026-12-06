import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import M3Slider from './M3Slider.vue'

it('渲染 md-slider 的 min/max/step 与 aria-label', async () => {
  const html = await renderToString(
    h(M3Slider, { modelValue: 12, min: 0, max: 40, step: 1, ariaLabel: '模糊度' })
  )
  expect(html).toContain('<md-slider')
  expect(html).toContain('min="0"')
  expect(html).toContain('max="40"')
  expect(html).toContain('step="1"')
  expect(html).toContain('value="12"')
  expect(html).toContain('aria-label="模糊度"')
})

it('滑块右侧实时显示当前值', async () => {
  const html = await renderToString(
    h(M3Slider, { modelValue: 12.5, min: 0, max: 40, step: 1, ariaLabel: '模糊度' })
  )
  expect(html).toMatch(/class="value"[^>]*>\s*12\.5/)
})
