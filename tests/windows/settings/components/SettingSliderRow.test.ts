import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingSliderRow from '../../../../src/windows/settings/components/SettingSliderRow.vue'

it('透传滑块范围与 aria-label，不暴露 defaultValue', async () => {
  const html = await renderToString(
    h(SettingSliderRow, {
      label: '模糊度',
      modelValue: 12,
      min: 0,
      max: 40,
      step: 1,
      disabled: true,
    })
  )
  expect(html).toContain('<md-slider')
  expect(html).toContain('min="0"')
  expect(html).toContain('max="40"')
  expect(html).toContain('step="1"')
  expect(html).toContain('aria-label="模糊度"')
  expect(html).toMatch(/<md-slider[^>]*\bdisabled\b/)
  expect(SettingSliderRow.props).not.toHaveProperty('defaultValue')
})
