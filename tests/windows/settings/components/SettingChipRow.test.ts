// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import SettingChipRow from '../../../../src/windows/settings/components/SettingChipRow.vue'

const options = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
]

function mount(
  props: {
    label: string
    options: typeof options
    modelValue?: string | string[] | null
    multiple?: boolean
  },
  seen: unknown[]
): HTMLElement {
  const host = document.createElement('div')
  document.body.appendChild(host)
  createApp({
    render: () => h(SettingChipRow, {
      ...props,
      'onUpdate:modelValue': (value: string | string[]) => { seen.push(value) },
    }),
  }).mount(host)
  return host
}

it('SSR 渲染 chip 组与每项 aria-label', async () => {
  const html = await renderToString(
    h(SettingChipRow, { label: '明暗', options, modelValue: 'light', disabled: true })
  )
  expect(html.match(/<md-filter-chip/g)).toHaveLength(2)
  expect(html).toMatch(/跟随系统(?:<!--]-->)?<\/md-filter-chip>/)
  expect(html).toMatch(/浅色(?:<!--]-->)?<\/md-filter-chip>/)
  expect(html).toContain('aria-label="明暗：跟随系统"')
  expect(html).toMatch(/<md-filter-chip[^>]*\bdisabled\b/)
})

it('单选点已选项不发事件，点新项发新值', async () => {
  const seen: unknown[] = []
  const host = mount({ label: '明暗', options, modelValue: 'light' }, seen)
  const chips = host.querySelectorAll('md-filter-chip')
  chips[1].dispatchEvent(new Event('click', { bubbles: true }))
  await nextTick()
  expect(seen).toEqual([])
  chips[0].dispatchEvent(new Event('click', { bubbles: true }))
  await nextTick()
  expect(seen).toEqual(['system'])
})

it('多选点击增删并发新数组', async () => {
  const original = ['light']
  const seen: unknown[] = []
  const host = mount({ label: '风格', options, multiple: true, modelValue: original }, seen)
  const chips = host.querySelectorAll('md-filter-chip')
  chips[0].dispatchEvent(new Event('click', { bubbles: true }))
  await nextTick()
  expect(seen).toEqual([['light', 'system']])
  expect(original).toEqual(['light'])
})
