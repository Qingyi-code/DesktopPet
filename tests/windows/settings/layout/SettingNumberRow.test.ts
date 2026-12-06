import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parseNumberSetting } from '../../../../src/windows/settings/layout/number-value'
import SettingNumberRow from '../../../../src/windows/settings/layout/SettingNumberRow.vue'

it('parseNumberSetting 把空串和非有限数字归一为 null', () => {
  expect(parseNumberSetting('')).toBeNull()
  expect(parseNumberSetting('abc')).toBeNull()
  expect(parseNumberSetting('1e')).toBeNull()
  expect(parseNumberSetting('-')).toBeNull()
  expect(parseNumberSetting('0.5')).toBe(0.5)
})

it('渲染数字输入并透传 min/max/step', async () => {
  const html = await renderToString(
    h(SettingNumberRow, {
      label: '缩放',
      modelValue: 1,
      min: 0.5,
      max: 2,
      step: 0.1,
    })
  )
  expect(html).toContain('<md-outlined-text-field')
  expect(html).toContain('type="number"')
  expect(html).toContain('min="0.5"')
  expect(html).toContain('max="2"')
  expect(html).toContain('step="0.1"')
})
