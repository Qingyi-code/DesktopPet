// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parseNumberSetting } from '../../../../src/windows/settings/components/number-value'
import SettingNumberRow from '../../../../src/windows/settings/components/SettingNumberRow.vue'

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

it('中间输入态不被父组件回写清空', async () => {
  const model = ref<number | null>(1)
  const host = document.createElement('div')
  document.body.appendChild(host)
  createApp({
    render: () => h(SettingNumberRow, {
      label: '缩放',
      modelValue: model.value,
      'onUpdate:modelValue': (value: number | null) => { model.value = value },
    }),
  }).mount(host)
  const input = host.querySelector('md-outlined-text-field') as HTMLElement & { value: string }

  input.value = '-'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
  expect(model.value).toBeNull()
  expect(input.value).toBe('-')

  input.value = '-5'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
  expect(model.value).toBe(-5)
  expect(input.value).toBe('-5')
})
