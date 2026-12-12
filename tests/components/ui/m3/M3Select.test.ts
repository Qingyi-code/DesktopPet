import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import M3Select from '../../../../src/components/ui/m3/M3Select.vue'

it('渲染选项文本与 aria-label', async () => {
  const html = await renderToString(
    h(M3Select, {
      modelValue: 'hide',
      ariaLabel: '关闭面板时',
      options: [
        { value: 'hide', label: '隐藏' },
        { value: 'quit', label: '退出应用' },
      ],
    })
  )
  expect(html).toContain('<md-outlined-select')
  expect(html).toContain('md-select-option')
  expect(html).toContain('隐藏')
  expect(html).toContain('退出应用')
  expect(html).toContain('aria-label="关闭面板时"')
})

it('支持 size prop，默认 md', async () => {
  const props = {
    modelValue: 'hide',
    ariaLabel: '关闭面板时',
    options: [
      { value: 'hide', label: '隐藏' },
      { value: 'quit', label: '退出应用' },
    ],
  }
  const html = await renderToString(h(M3Select, props))
  expect(html).toContain('m3-select--md')

  const small = await renderToString(h(M3Select, { ...props, size: 'sm' }))
  expect(small).toContain('m3-select--sm')

  const large = await renderToString(h(M3Select, { ...props, size: 'lg' }))
  expect(large).toContain('m3-select--lg')
})
