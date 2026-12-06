import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingTextFieldRow from '../../../../src/windows/settings/components/SettingTextFieldRow.vue'

it('渲染文本框并透传 type/placeholder/disabled', async () => {
  const html = await renderToString(
    h(SettingTextFieldRow, {
      label: 'API Key',
      comment: '存在本机',
      type: 'password',
      placeholder: '未设置',
      modelValue: 'secret',
      disabled: true,
    })
  )
  expect(html).toContain('<md-outlined-text-field')
  expect(html).toContain('type="password"')
  expect(html).toContain('placeholder="未设置"')
  expect(html).toContain('aria-label="API Key"')
  expect(html).toMatch(/<md-outlined-text-field[^>]*\bdisabled\b/)
})

it('null 走默认值，空串保持空串', async () => {
  const fallback = await renderToString(
    h(SettingTextFieldRow, { label: '名称', modelValue: null, defaultValue: 'pet' })
  )
  const empty = await renderToString(
    h(SettingTextFieldRow, { label: '名称', modelValue: '' })
  )
  expect(fallback).toContain('value="pet"')
  expect(empty).toMatch(/<md-outlined-text-field value(?:\s|>)/)
})
