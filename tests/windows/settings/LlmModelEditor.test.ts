import { expect, it } from 'vitest'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import LlmModelEditor from '../../../src/windows/settings/LlmModelEditor.vue'

it('类型 chip 仍走 setType 且保留字段重置', async () => {
  const html = await renderToString(
    h(LlmModelEditor, {
      model: null,
      keySaved: false,
      submit: async () => {},
      close: () => {},
    })
  )
  expect(html.match(/<md-filter-chip/g)).toHaveLength(2)
  expect(html).not.toContain('<md-radio')
  expect(html).toContain('OpenAI 兼容')
  expect(html).toContain('诗酱')
})
