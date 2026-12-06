import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingSelectRow from '../../../../src/windows/settings/components/SettingSelectRow.vue'

const options = [
  { value: 'remember', label: '记住位置' },
  { value: 'default', label: '每次回默认位置' },
]

it('渲染下拉选项与 aria-label', async () => {
  const html = await renderToString(
    h(SettingSelectRow, { label: '位置', options, modelValue: 'remember', ariaLabel: '宠物位置' })
  )
  expect(html).toContain('<md-outlined-select')
  expect(html).toContain('记住位置')
  expect(html).toContain('aria-label="宠物位置"')
})

it('size 同时作用于行高与下拉密度，null 走默认值', async () => {
  const html = await renderToString(
    h(SettingSelectRow, { label: '位置', options, modelValue: null, defaultValue: 'default', size: 'xs' })
  )
  expect(html).toContain('dp-row--xs')
  expect(html).toContain('m3-select--sm')
  expect(html).toContain('value="default"')
})
